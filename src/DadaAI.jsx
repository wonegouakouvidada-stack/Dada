import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import JSZip from 'jszip';
import { Document, Packer, Paragraph } from 'docx';
import { logActivity } from './ActivityHistory';
import { supabase } from './supabase';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const words = {
  fr: {
    title: 'Dada AI',
    sub: '',
    welcome: 'Bonjour ! Je suis Dada AI. Envoyez un document ou décrivez le travail à réaliser : je vais m’en occuper.',
    placeholder: 'Ex. : Convertis ce PDF en Word…',
    attach: 'Joindre des fichiers', send: 'Envoyer', busy: 'Dada AI travaille…',
    zipInfo: 'Archive ZIP extraite : ',
    download: 'Télécharger le résultat Word', ready: 'Votre fichier est prêt.',
    needFile: 'Joignez le fichier concerné pour que je puisse effectuer cette opération.',
    unsupported: 'Je ne peux pas encore traiter ce format directement. Essayez avec un PDF, JPG, PNG ou WebP.',
    failed: 'Le traitement a échoué. Vérifiez le fichier et réessayez.',
    file: 'Fichier joint', remove: 'Retirer', saved: 'Document Word créé.',
    noAi: 'Le service de réponse intelligente n’est pas encore configuré. Les opérations sur fichiers disponibles restent utilisables.',
    actions: ['Convertir un PDF en Word','Fusionner des PDF','Extraire des pages d’un PDF','Compresser un PDF','Compresser une image','Convertir des images en PDF','Convertir un PDF en JPG','Redimensionner une image','Pivoter une image','Résumer un document','Corriger un texte']
  },
  en: {
    title: 'Dada AI',
    sub: '',
    welcome: 'Hello! I’m Dada AI. Attach a document or describe the task and I’ll take care of it.',
    placeholder: 'E.g. Convert this PDF to Word…',
    attach: 'Attach files', send: 'Send', busy: 'Dada AI is working…',
    zipInfo: 'ZIP archive extracted: ',
    download: 'Download Word result', ready: 'Your file is ready.',
    needFile: 'Attach the file needed for this task.',
    unsupported: 'I cannot process this format directly yet. Try PDF, JPG, PNG or WebP.',
    failed: 'Processing failed. Check the file and try again.',
    file: 'Attached file', remove: 'Remove', saved: 'Word document created.',
    noAi: 'The intelligent response service is not configured yet. Available file operations can still be used.',
    actions: ['Convert PDF to Word','Merge PDFs','Extract PDF pages','Compress a PDF','Compress an image','Convert images to PDF','Convert PDF to JPG','Resize an image','Rotate an image','Summarize a document','Proofread text']
  }
};

const stem = name => name.replace(/\.[^.]+$/, '');
const matches = (s, patterns) => patterns.some(p => p.test(s));

async function pdfText(file) {
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    pages.push(content.items.map(x => x.str || '').join(' '));
  }
  return pages.join('\n\n');
}


async function expandArchives(input, depth = 0) {
  if (depth > 2) throw new Error('Les archives ZIP imbriquées sont trop profondes.');
  const output = [];
  for (const file of input) {
    const isZip = file.name.toLowerCase().endsWith('.zip') || file.type === 'application/zip' || file.type === 'application/x-zip-compressed';
    if (!isZip) { output.push(file); continue; }
    if (file.size > 30 * 1024 * 1024) throw new Error('Une archive ZIP dépasse la limite de 30 Mo.');
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    let expanded = 0;
    const entries = Object.values(zip.files).filter(entry => !entry.dir);
    for (const entry of entries) {
      const blob = await entry.async('blob');
      expanded += blob.size;
      if (expanded > 100 * 1024 * 1024) throw new Error('Le contenu décompressé dépasse la limite de 100 Mo.');
      const name = entry.name.split('/').pop();
      if (!name || name.startsWith('__MACOSX') || name.startsWith('.')) continue;
      output.push(new File([blob], name, { type: blob.type || '' }));
    }
  }
  return output;
}


async function loadImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url; });
    return img;
  } finally {
    // The image keeps its decoded pixels after the temporary URL is released.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
function canvasBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Impossible de créer le fichier image.')), type, quality));
}
function imageMime(format) {
  if (format === 'png') return 'image/png';
  if (format === 'webp') return 'image/webp';
  return 'image/jpeg';
}

function pageIndexes(spec, total) {
  const out = new Set();
  for (const part of spec.split(',')) {
    const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) throw new Error('Invalid page selection');
    const a = Number(m[1]), b = Number(m[2] || m[1]);
    if (a < 1 || b < a || b > total) throw new Error('Page number out of range');
    for (let n = a; n <= b; n++) out.add(n - 1);
  }
  return [...out].sort((a,b) => a-b);
}

export default function DadaAI({ session, lang = 'fr', conversationToOpen = null, onConversationOpened }) {
  const t = words[lang] || words.fr;
  const [isPremium, setIsPremium] = useState(false);
  const chatRef = useRef(null);
  const [messages, setMessages] = useState([]);
  useEffect(() => {
    let active = true;
    setIsPremium(false);
    if (!session?.user?.id) return () => { active = false; };
    (async () => {
      try {
        const { data, error } = await supabase
          .from('subscriptions')
          .select('status,current_period_end,plans!inner(code)')
          .eq('user_id', session.user.id)
          .in('status', ['active', 'trialing'])
          .order('created_at', { ascending: false })
          .limit(10);
        if (error) throw error;
        const premium = (data || []).some(item =>
          String(item.plans?.code || '').startsWith('premium') &&
          (!item.current_period_end || new Date(item.current_period_end).getTime() > Date.now())
        );
        if (active) setIsPremium(premium);
      } catch (error) {
        console.warn('Vérification de l’abonnement impossible : protection gratuite conservée.', error);
        if (active) setIsPremium(false);
      }
    })();
    return () => { active = false; };
  }, [session?.user?.id]);
  useEffect(() => {
    // Android native wrapper enables FLAG_SECURE for free accounts.
    try {
      window.DadaNative?.setScreenProtection?.(!isPremium);
    } catch (error) {
      console.warn('Protection Android indisponible :', error);
    }
  }, [isPremium]);

  useEffect(() => {
    if (isPremium || !chatRef.current) return;
    const node = chatRef.current;
    const block = event => event.preventDefault();
    const blockKeys = event => {
      if (!node.contains(event.target)) return;
      const key = String(event.key || '').toLowerCase();
      if ((event.ctrlKey || event.metaKey) && ['a', 'c', 'x', 'p', 's'].includes(key)) block(event);
    };
    node.addEventListener('copy', block);
    node.addEventListener('cut', block);
    node.addEventListener('contextmenu', block);
    node.addEventListener('selectstart', block);
    node.addEventListener('dragstart', block);
    document.addEventListener('keydown', blockKeys, true);
    return () => {
      node.removeEventListener('copy', block);
      node.removeEventListener('cut', block);
      node.removeEventListener('contextmenu', block);
      node.removeEventListener('selectstart', block);
      node.removeEventListener('dragstart', block);
      document.removeEventListener('keydown', blockKeys, true);
    };
  }, [isPremium, messages.length]);
  const activeConversationKey = session?.user?.id ? 'dada-world-active-conversation:' + session.user.id : null;
  const [conversationId, setConversationId] = useState(() => {
    try {
      const saved = session?.user?.id && localStorage.getItem('dada-world-active-conversation:' + session.user.id);
      return saved || crypto.randomUUID();
    } catch { return crypto.randomUUID(); }
  });
  const loadedConversationId = useRef(null);
  const [conversationList, setConversationList] = useState([]);
  const conversationApi = ''; // Same-origin Pages Function proxies requests to the Cloudflare Worker.
  useEffect(() => {
    let active = true;
    (async () => {
      if (!session?.access_token) return;
      try {
        const response = await fetch(conversationApi + '/api/conversations', {
          headers: { Authorization: 'Bearer ' + session.access_token }
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok && active) setConversationList(data.conversations || []);
      } catch (error) {
        console.warn('Impossible de charger la liste des conversations:', error);
      }
    })();
    return () => { active = false; };
  }, [session?.access_token]);
  async function openConversation(id) {
    if (!id || !session?.access_token) return false;
    try {
      const response = await fetch(conversationApi + '/api/conversations/' + id, {
        headers: { Authorization: 'Bearer ' + session.access_token }, cache: 'no-store'
      });
      const saved = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(saved.error || 'Conversation indisponible (' + response.status + ').');
      if (!Array.isArray(saved.messages)) throw new Error('Le contenu de cette discussion est invalide.');
      setConversationId(id);
      if (activeConversationKey) { try { localStorage.setItem(activeConversationKey, id); } catch {} }
      setMessages(saved.messages); setLastResult(''); setError('');
      return true;
    } catch (error) { setError(error.message || 'Impossible d’ouvrir cette conversation.'); return false; }
  }
  function newConversation() {
    const nextId = crypto.randomUUID();
    setConversationId(nextId);
    setMessages([]);
    setGeneratedFiles([]);
    setLastResult('');
    setError('');
    if (activeConversationKey) {
      try { localStorage.setItem(activeConversationKey, nextId); } catch (storageError) { console.warn('Conversation active non mémorisée sur cet appareil.', storageError); }
    }
  }
  useEffect(() => {
    if (!conversationId || !activeConversationKey) return;
    try { localStorage.setItem(activeConversationKey, conversationId); }
    catch (storageError) { console.warn('Impossible de mémoriser la conversation active.', storageError); }
  }, [conversationId, activeConversationKey]);
  useEffect(() => {
    if (!session?.access_token) return;
    let targetId = conversationToOpen;
    if (!targetId && activeConversationKey) {
      try { targetId = localStorage.getItem(activeConversationKey); } catch {}
    }
    if (!targetId || loadedConversationId.current === targetId) return;
    loadedConversationId.current = targetId;
    openConversation(targetId).then(opened => {
      if (opened) onConversationOpened?.();
      else if (loadedConversationId.current === targetId) loadedConversationId.current = null;
    });
  }, [session?.access_token, session?.user?.id, conversationToOpen, activeConversationKey]);
  async function persistConversation(nextMessages) {
    if (!session?.access_token) return;
    try {
      const response = await fetch(conversationApi + '/api/conversations/' + conversationId, {
        method: 'POST', headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: lang, messages: nextMessages })
      });
      if (!response.ok) console.warn('La conversation n’a pas pu être archivée dans R2.');
      else {
        const list = await fetch(conversationApi + '/api/conversations', { headers: { Authorization: 'Bearer ' + session.access_token } });
        const data = await list.json(); if (list.ok) setConversationList(data.conversations || []);
      }
    } catch (error) { console.warn('Erreur d’archivage R2:', error); }
  }

  async function saveResult(blob, name) {
    const ext = name.split('.').pop().toLowerCase();
    const mime = blob.type || ({pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',zip:'application/zip',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'})[ext] || 'application/octet-stream';
    if (session?.access_token) {
      try {
        const stored = await fetch(conversationApi + '/api/files', { method:'POST', headers:{Authorization:'Bearer '+session.access_token,'Content-Type':mime,'X-File-Name':name}, body:blob });
        if (!stored.ok) { const issue = (await stored.json().catch(()=>({}))).error || name; throw new Error('Archivage dans Mes fichiers impossible : '+issue); }
        await logActivity(session.user.id,'file_upload','Résultat archivé dans Mes fichiers',name);
      } catch (error) { setError(error.message || 'Impossible d’archiver le fichier.'); }
    }
    const url = URL.createObjectURL(blob);
    setGeneratedFiles(old => [...old, { name, url }]);
    return url;
  }
  const [prompt, setPrompt] = useState('');
  const [toolsOpen, setToolsOpen] = useState(false);
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [lastResult, setLastResult] = useState('');
  const [generatedFiles, setGeneratedFiles] = useState([]);
  const picker = useRef(null);

  function handleFileSelection(event) {
    const input = event.currentTarget;
    let selected = [];
    try {
      selected = Array.from(input?.files || []).filter(file => file && typeof file.name === 'string');
    } catch (selectionError) {
      console.warn('Lecture de la pièce jointe impossible:', selectionError);
      setError(lang === 'fr' ? 'Impossible de lire ce fichier. Réessayez avec un autre fichier.' : 'Unable to read this file. Please try another file.');
      return;
    }
    if (!selected.length) return;
    setError('');
    setFiles(previous => [...previous, ...selected].slice(0, 10));
  }

  async function processFiles(instruction, attached) {
    const lower = instruction.toLowerCase();
    const pdfs = attached.filter(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
    const images = attached.filter(f => (f.type || '').startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(f.name));
    const wantsMerge = matches(lower, [/fusion/, /combine/, /merge/, /rassembler/]);
    const wantsSplit = matches(lower, [/extraire/, /séparer/, /separer/, /split/, /pages?\s*\d/]);
    const wantsWord = matches(lower, [/word/, /docx/, /convert/]) && pdfs.length > 0;
    const wantsPdfOptimize = matches(lower, [/compress/, /optimis/, /allég/, /alleg/]) && pdfs.length > 0;
    const wantsSummary = matches(lower, [/résum/, /resum/, /summary/, /synthèse/, /synthese/, /corrig/, /reformul/, /tradui/, /translate/]);

    if (wantsMerge) {
      if (pdfs.length < 2) throw new Error(t.needFile + ' (au moins deux PDF)');
      const merged = await PDFDocument.create();
      for (const file of pdfs) {
        const source = await PDFDocument.load(await file.arrayBuffer());
        const pages = await merged.copyPages(source, source.getPageIndices());
        pages.forEach(p => merged.addPage(p));
      }
      await saveResult(new Blob([await merged.save({ useObjectStreams: true })], { type: 'application/pdf' }), 'dada-world-fusion.pdf');
      return lang === 'fr' ? 'J’ai fusionné les ' + pdfs.length + ' PDF. Le fichier fusionné est prêt.' : 'I merged ' + pdfs.length + ' PDFs. The merged file is ready.';
    }
    if (wantsSplit) {
      if (pdfs.length !== 1) throw new Error(t.needFile + ' (un seul PDF)');
      const match = lower.match(/(?:pages?|page)\s*(?:n°|no\.?|:)?\s*([\d,\s-]+)/i);
      const spec = match?.[1]?.trim() || window.prompt(lang === 'fr' ? 'Quelles pages extraire ? Exemple : 1-3,5' : 'Which pages should I extract? Example: 1-3,5');
      if (!spec) return lang === 'fr' ? 'Indiquez les pages à extraire, par exemple 1-3,5.' : 'Please specify pages, e.g. 1-3,5.';
      const source = await PDFDocument.load(await pdfs[0].arrayBuffer());
      const out = await PDFDocument.create();
      const pages = await out.copyPages(source, pageIndexes(spec, source.getPageCount()));
      pages.forEach(p => out.addPage(p));
      await saveResult(new Blob([await out.save()], { type: 'application/pdf' }), stem(pdfs[0].name) + '-extrait.pdf');
      return lang === 'fr' ? 'J’ai extrait les pages ' + spec + ' et le nouveau PDF est prêt.' : 'I extracted pages ' + spec + ' and the new PDF is ready.';
    }
    if (wantsWord) {
      if (pdfs.length !== 1) throw new Error(t.needFile + ' (un seul PDF)');
      const text = await pdfText(pdfs[0]);
      if (!text.trim()) throw new Error(lang === 'fr' ? 'Ce PDF semble être un scan ou une image. La conversion en Word nécessite une reconnaissance OCR, qui n’est pas encore activée.' : 'This PDF appears to be a scan or image. Word conversion requires OCR, which is not enabled yet.');
      const doc = new Document({ sections: [{ children: text.split(/\n+/).filter(Boolean).map(line => new Paragraph(line)) }] });
      await saveResult(await Packer.toBlob(doc), stem(pdfs[0].name) + '.docx');
      return lang === 'fr' ? 'J’ai converti le texte du PDF en document Word. La mise en page complexe et les images peuvent nécessiter des ajustements.' : 'I converted the PDF text into a Word document. Complex layouts and images may need adjustments.';
    }
    if (wantsPdfOptimize) {
      if (pdfs.length !== 1) throw new Error(t.needFile + ' (un seul PDF)');
      const source = await PDFDocument.load(await pdfs[0].arrayBuffer());
      const structural = await source.save({ useObjectStreams: true, objectsPerTick: 50 });
      let best = structural;
      // Also try a lower-resolution JPEG PDF; keep it only if it is smaller.
      try {
        const rendered = await pdfjsLib.getDocument({ data: new Uint8Array(await pdfs[0].arrayBuffer()) }).promise;
        const rasterPdf = await PDFDocument.create();
        for (let n = 1; n <= rendered.numPages; n++) {
          const page = await rendered.getPage(n);
          const viewport = page.getViewport({ scale: 1.25 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
          const jpg = await canvasBlob(canvas, 'image/jpeg', 0.62);
          const embedded = await rasterPdf.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
          const size = source.getPage(n - 1).getSize();
          const outPage = rasterPdf.addPage([size.width, size.height]);
          outPage.drawImage(embedded, { x: 0, y: 0, width: size.width, height: size.height });
        }
        const rasterBytes = await rasterPdf.save({ useObjectStreams: true });
        if (rasterBytes.length < best.length) best = rasterBytes;
      } catch (renderError) {
        console.warn('Compression visuelle indisponible ; optimisation structurelle conservée.', renderError);
      }
      await saveResult(new Blob([best], { type: 'application/pdf' }), stem(pdfs[0].name) + '-compresse.pdf');
      const reduced = Math.max(0, Math.round((1 - best.length / pdfs[0].size) * 100));
      return lang === 'fr'
        ? 'Compression terminée. Taille initiale : ' + (pdfs[0].size / 1024 / 1024).toFixed(2) + ' Mo ; résultat : ' + (best.length / 1024 / 1024).toFixed(2) + ' Mo (' + (reduced > 0 ? reduced + ' % plus léger' : 'aucune réduction obtenue') + '). Si la version compressée est aplatie, le texte ne sera plus sélectionnable.'
        : 'Compression finished. Original: ' + (pdfs[0].size / 1024 / 1024).toFixed(2) + ' MB; result: ' + (best.length / 1024 / 1024).toFixed(2) + ' MB (' + (reduced > 0 ? reduced + '% smaller' : 'no reduction') + '). Text may no longer be selectable if flattened.';
    }
    const wantsImageToPdf = images.length > 0 && matches(lower, [/image.*pdf/, /images?.*pdf/, /photo.*pdf/, /jpg.*pdf/, /png.*pdf/, /convert.*pdf/, /en pdf/]);
    const wantsPdfToImage = pdfs.length > 0 && matches(lower, [/pdf.*image/, /pdf.*jpg/, /pdf.*png/, /convert.*jpg/, /convert.*png/, /extraire.*image/]);
    if (wantsImageToPdf) {
      const out = await PDFDocument.create();
      for (const file of images) {
        const img = await loadImage(file);
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
        canvas.getContext('2d').drawImage(img, 0, 0);
        const png = await canvasBlob(canvas, 'image/png');
        const bytes = new Uint8Array(await png.arrayBuffer());
        const embedded = await out.embedPng(bytes);
        const page = out.addPage([embedded.width, embedded.height]);
        page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
      }
      await saveResult(new Blob([await out.save()], { type: 'application/pdf' }), 'dada-images.pdf');
      return lang === 'fr' ? 'J’ai converti les images sélectionnées en un seul PDF.' : 'I converted the selected images into one PDF.';
    }
    if (wantsPdfToImage) {
      if (pdfs.length !== 1) throw new Error(t.needFile + ' (un seul PDF à la fois)');
      const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await pdfs[0].arrayBuffer()) }).promise;
      const archive = new JSZip();
      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n);
        const viewport = page.getViewport({ scale: 1.7 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        const blob = await canvasBlob(canvas, 'image/jpeg', 0.9);
        archive.file(stem(pdfs[0].name) + '-page-' + n + '.jpg', blob);
      }
      const zipBlob = await archive.generateAsync({ type: 'blob' });
      await saveResult(zipBlob, stem(pdfs[0].name) + '-images-jpg.zip');
      return lang === 'fr' ? 'J’ai converti les ' + pdf.numPages + ' pages en JPG et regroupé les images dans un fichier ZIP.' : 'I converted all ' + pdf.numPages + ' pages to JPG and packed the images into one ZIP file.';
    }
    if (images.length && matches(lower, [/compresser/, /compress/, /rédui/, /redui/, /taille/, /resize/, /redimension/, /convertir/, /convert/, /format/, /pivoter/, /rotation/, /tourner/, /recadrer/, /crop/])) {
      const imageArchive = images.length > 1 ? new JSZip() : null;
      const formatMatch = lower.match(/\b(webp|png|jpe?g|jpg)\b/);
      const format = formatMatch ? (formatMatch[1].startsWith('jp') ? 'jpg' : formatMatch[1]) : (matches(lower, [/png/]) ? 'png' : matches(lower, [/webp/]) ? 'webp' : 'jpg');
      const dimensionMatch = lower.match(/(\d{2,4})\s*[x×]\s*(\d{2,4})/);
      const qualityMatch = lower.match(/(\d{1,3})\s*%/);
      const quality = Math.min(1, Math.max(0.2, qualityMatch ? Number(qualityMatch[1]) / 100 : 0.78));
      const rotationMatch = lower.match(/(?:rotation|tourner|pivoter)\s*(?:de)?\s*(90|180|270)\s*°?/);
      const rotation = rotationMatch ? Number(rotationMatch[1]) : (matches(lower, [/gauche/, /left/]) ? 270 : (matches(lower, [/pivoter/, /tourner/, /rotate/]) ? 90 : 0));
      for (const file of images) {
        const img = await loadImage(file);
        let width = img.naturalWidth, height = img.naturalHeight;
        if (dimensionMatch) {
          const targetW = Number(dimensionMatch[1]), targetH = Number(dimensionMatch[2]);
          if (matches(lower, [/recadrer/, /crop/])) {
            const targetRatio = targetW / targetH, sourceRatio = width / height;
            let cropW = width, cropH = height;
            if (sourceRatio > targetRatio) cropW = Math.round(height * targetRatio);
            else cropH = Math.round(width / targetRatio);
            const sx = Math.round((width - cropW) / 2), sy = Math.round((height - cropH) / 2);
            const cropCanvas = document.createElement('canvas');
            cropCanvas.width = targetW; cropCanvas.height = targetH;
            cropCanvas.getContext('2d').drawImage(img, sx, sy, cropW, cropH, 0, 0, targetW, targetH);
            width = targetW; height = targetH;
            const blob = await canvasBlob(cropCanvas, imageMime(format), format === 'png' ? undefined : quality);
            await saveResult(blob, stem(file.name) + '-recadree.' + (format === 'jpg' ? 'jpg' : format));
            continue;
          }
          const scale = Math.min(targetW / width, targetH / height);
          width = Math.max(1, Math.round(width * scale)); height = Math.max(1, Math.round(height * scale));
        } else if (matches(lower, [/redimension/, /resize/, /rédui/, /redui/, /compress/, /compresser/])) {
          // A resize request without explicit dimensions must still change the pixels.
          // Reduce by 50%, while keeping very large images within a 1800px maximum side.
          const maxSide = 1800;
          const scale = Math.min(0.5, maxSide / Math.max(width, height));
          width = Math.max(1, Math.round(width * scale));
          height = Math.max(1, Math.round(height * scale));
        }
        const swap = rotation === 90 || rotation === 270;
        const canvas = document.createElement('canvas');
        canvas.width = swap ? height : width; canvas.height = swap ? width : height;
        const ctx = canvas.getContext('2d');
        if (rotation) {
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.rotate(rotation * Math.PI / 180);
          ctx.drawImage(img, -width / 2, -height / 2, width, height);
        } else ctx.drawImage(img, 0, 0, width, height);
        const blob = await canvasBlob(canvas, imageMime(format), format === 'png' ? undefined : quality);
        const outputName = stem(file.name) + '-modifiee.' + (format === 'jpg' ? 'jpg' : format);
        if (imageArchive) imageArchive.file(outputName, blob);
        else await saveResult(blob, outputName);
      }
      if (imageArchive) {
        const zipBlob = await imageArchive.generateAsync({ type: 'blob' });
        await saveResult(zipBlob, 'dada-images-modifiees.zip');
      }
      const didResize = matches(lower, [/redimension/, /resize/, /rédui/, /redui/, /compress/, /compresser/]);
      const detail = dimensionMatch ? dimensionMatch[1] + '×' + dimensionMatch[2] : (didResize ? (lang === 'fr' ? 'redimensionnement à 50 %' : 'resized to 50%') : (matches(lower, [/compress/, /compresser/]) ? 'compression' : 'conversion de format'));
      return lang === 'fr' ? 'J’ai traité ' + images.length + ' image(s) : ' + detail + ', format ' + format.toUpperCase() + (rotation ? ', rotation ' + rotation + '°' : '') + '. Les fichiers sont prêts dans la conversation.' : 'Processed ' + images.length + ' image(s): ' + detail + ', ' + format.toUpperCase() + ' format' + (rotation ? ', rotated ' + rotation + '°' : '') + '. Files are ready in the conversation.';
    }
    if (wantsSummary && images.length) {
      const imageFile = images[0];
      if (imageFile.size > 6 * 1024 * 1024) throw new Error(lang === 'fr' ? 'Cette image dépasse 6 Mo. Réduisez sa taille avant de demander son analyse.' : 'This image is larger than 6 MB. Please resize it before analysis.');
      const imageData = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error(lang === 'fr' ? 'Impossible de lire cette image.' : 'Unable to read this image.'));
        reader.readAsDataURL(imageFile);
      });
      return await askAI(instruction || (lang === 'fr' ? 'Décris et analyse cette image.' : 'Describe and analyze this image.'), '', imageData);
    }
    if (wantsSummary && attached.length) {
      const parts = [];
      for (const file of attached) {
        const name = file.name.toLowerCase();
        let content = '';
        if (file.type === 'application/pdf' || name.endsWith('.pdf')) content = await pdfText(file);
        else if (name.endsWith('.docx')) {
          const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
          content = result.value;
        } else if (file.type.startsWith('text/') || /\.(txt|csv)$/i.test(name)) content = await file.text();
        else if (name.endsWith('.rtf')) content = (await file.text()).replace(/\\'[0-9a-f]{2}/gi, ' ').replace(/\\[a-z]+-?\d* ?/gi, ' ').replace(/[{}]/g, ' ');
        else throw new Error(lang === 'fr' ? 'Pour analyser ce fichier, utilisez un PDF, DOCX, TXT, CSV ou RTF. Les images peuvent être redimensionnées ou compressées.' : 'To analyze this file, use PDF, DOCX, TXT, CSV or RTF. Images can be resized or compressed.');
        if (content.trim()) parts.push('### ' + file.name + '\n' + content);
      }
      if (!parts.length) throw new Error(t.unsupported);
      return await askAI(instruction, parts.join('\n\n').slice(0, 18000));
    }
    return null;
  }

  async function askAI(instruction, documentText = '', imageData = '') {
    if (!session?.access_token) throw new Error(lang === 'fr' ? 'Connectez-vous pour utiliser le résumé et la correction intelligents.' : 'Please sign in to use AI summarization and proofreading.');
    const api = (import.meta.env.VITE_API_URL || window.location.origin).replace(/\/+$/, '');
    const response = await fetch(api + '/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
      body: JSON.stringify({ message: instruction, documentText: documentText.slice(0, 18000), imageData, language: lang })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || data.detail || t.noAi);
    if (typeof data.reply !== 'string' || !data.reply.trim()) throw new Error(t.noAi);
    return data.reply;
  }

  async function send(e) {
    e?.preventDefault();
    const text = prompt.trim();
    if ((!text && !files.length) || busy) return;
    setPrompt(''); setError(''); setLastResult(''); setBusy(true);
    let attached = [...files];
    setFiles([]);
    const userMessage = { role: 'user', text, files: attached.map(f => f.name) };
    const currentMessages = [...messages, userMessage];
    setMessages(currentMessages);
    // Archive the user's message before AI processing to protect it from refreshes.
    await persistConversation(currentMessages);
    try {
      try {
        await logActivity(session?.user?.id, 'ai_request', lang === 'fr' ? 'Message envoyé à Dada AI' : 'Message sent to Dada AI', attached.length ? attached.length + ' pièce(s) jointe(s)' : '');
      } catch (activityError) {
        console.warn('Historique d’activité indisponible, envoi poursuivi :', activityError);
      }
      let archiveWarning = '';
      for (const file of attached) {
        try {
          const uploadName = file.name.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/[^a-zA-Z0-9._ -]/g,'_');
          const stored = await fetch(conversationApi + '/api/files', { method: 'POST', headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': uploadName }, body: file });
          if (!stored.ok) {
            const issue = await stored.json().catch(() => ({}));
            archiveWarning = (lang === 'fr' ? 'Le fichier n’a pas pu être archivé dans Mes fichiers (' : 'The file could not be saved in My Files (') + stored.status + ') : ' + (issue.error || issue.detail || (lang === 'fr' ? 'erreur de stockage' : 'storage error')) + '. ';
            console.warn('Archivage R2 indisponible ; traitement IA poursuivi :', file.name, stored.status, issue);
          }
        } catch (archiveError) {
          archiveWarning = lang === 'fr' ? 'Le fichier n’a pas pu être archivé dans Mes fichiers, mais je poursuis son traitement. ' : 'The file could not be saved in My Files, but I will continue processing it. ';
          console.warn('Archivage R2 indisponible ; traitement IA poursuivi :', file.name, archiveError);
        }
      }
      attached = await expandArchives(attached);
      let reply = await processFiles(text, attached);
      if (!reply) {
        let docText = '';
        if (attached.length) {
          const first = attached[0];
          if (first.type === 'application/pdf' || first.name.toLowerCase().endsWith('.pdf')) docText = await pdfText(first);
          else if (first.name.toLowerCase().endsWith('.docx')) docText = (await mammoth.extractRawText({ arrayBuffer: await first.arrayBuffer() })).value;
          else if ((first.type || '').startsWith('text/') || /\.(txt|csv)$/i.test(first.name)) docText = await first.text();
        }
        const imageFile = attached.find(file => (file.type || '').startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(file.name));
        let imageData = '';
        if (imageFile) {
          if (imageFile.size > 6 * 1024 * 1024) throw new Error(lang === 'fr' ? 'Cette image dépasse 6 Mo. Réduisez sa taille avant de demander son analyse.' : 'This image is larger than 6 MB. Please resize it before analysis.');
          imageData = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error(lang === 'fr' ? 'Impossible de lire cette image.' : 'Unable to read this image.'));
            reader.readAsDataURL(imageFile);
          });
        }
        reply = await askAI(text || (lang === 'fr' ? 'Analyse ce fichier et explique son contenu.' : 'Analyze this file and explain its contents.'), docText, imageData);
      }
      const asksToCreateFile = /\b(crée|créer|génère|générer|prépare|préparer|fais|faire|donne|envoyer|envoie|télécharger|télécharge|exporte|exporter|convertis|convertir|mets)\b/i.test(text) || /\ben\s+(pdf|word)\b/i.test(text);
      const requestedFormat = asksToCreateFile && /\b(pdf)\b/i.test(text) ? 'pdf' : (asksToCreateFile && /\b(word|docx|document word)\b/i.test(text) ? 'docx' : null);
      if (requestedFormat && !generatedFiles.length && !attached.length) {
        if (requestedFormat === 'docx') {
          const doc = new Document({ sections: [{ children: reply.split(/\n/).map(line => new Paragraph(line)) }] });
          await saveResult(await Packer.toBlob(doc), 'dada-ai-document.docx');
        } else {
          const pdf = await PDFDocument.create(); const font = await pdf.embedFont(StandardFonts.Helvetica);
          let page = pdf.addPage(); let y = page.getHeight() - 48; const margin = 48, size = 11, lineHeight = 16, maxWidth = page.getWidth() - 96;
          const safe = String(reply).normalize('NFKD').replace(/[^\x20-\x7E\n]/g, '?');
          for (const paragraph of safe.split(/\r?\n/)) { let line = ''; for (const word of paragraph.split(/\s+/).filter(Boolean)) { const candidate = line ? line + ' ' + word : word; if (font.widthOfTextAtSize(candidate, size) > maxWidth && line) { if (y < margin + lineHeight) { page = pdf.addPage(); y = page.getHeight() - margin; } page.drawText(line, { x: margin, y, size, font }); y -= lineHeight; line = word; } else line = candidate; } if (line) { if (y < margin + lineHeight) { page = pdf.addPage(); y = page.getHeight() - margin; } page.drawText(line, { x: margin, y, size, font }); y -= lineHeight; } }
          await saveResult(new Blob([await pdf.save()], { type: 'application/pdf' }), 'dada-ai-document.pdf');
        }
      }
      const completedMessages = [...currentMessages, { role: 'assistant', text: reply }];
      setMessages(completedMessages);
      await persistConversation(completedMessages);
      setLastResult(reply);
      if (archiveWarning) setError(archiveWarning);
    } catch (err) {
      setError(err.message || t.failed);
      const failedMessages = [...currentMessages, { role: 'assistant', text: err.message || t.failed }];
      setMessages(failedMessages);
      await persistConversation(failedMessages);
    } finally { setBusy(false); }
  }


  return <section id="ai" className="assistant agent-assistant">
    <div className="assistant-head"><div className="avatar">✦</div><div><h2>Dada AI</h2></div><span className="online" /></div>
    <div className="agent-tools-menu">
      <button className="agent-tools-toggle" type="button" aria-expanded={toolsOpen} aria-haspopup="true" onClick={() => setToolsOpen(open => !open)}>
        <span>☷</span> {lang==='fr'?'Outils':'Tools'} <span className="agent-tools-chevron">{toolsOpen?'▴':'▾'}</span>
      </button>
      {toolsOpen && <div className="agent-tools-dropdown" role="menu">
        <button type="button" role="menuitem" onClick={() => { newConversation(); setToolsOpen(false); }}>✍️ {lang==='fr'?'Nouvelle discussion':'New chat'}</button>
        <div className="agent-tools-dropdown-title">{lang==='fr'?'Que voulez-vous faire ?':'What would you like to do?'}</div>
        {t.actions.map((x,i)=><button key={x} type="button" role="menuitem" onClick={() => { setPrompt(x); setToolsOpen(false); }}>{x}</button>)}
      </div>}
    </div>
    <div ref={chatRef} className={"chat agent-chat " + (!isPremium ? "free-protected" : "")}>
      {!isPremium && <span className="free-protection-note">{lang === 'fr' ? 'Résultats protégés — passez à Premium pour profiter librement de vos réponses.' : 'Protected results — upgrade to Premium for full access to your answers.'}</span>}
      {messages.map((m,i)=><div key={i} className={'agent-message ' + (m.role === 'user' ? 'user-message' : '')}>
        <div className={'bubble ' + (m.role === 'user' ? 'user-bubble' : 'assistant-bubble')}>{m.text}</div>
        {m.files?.length > 0 && <small>{t.file}: {m.files.join(', ')}</small>}
      </div>)}
      {busy && <div className="bubble assistant-bubble">{t.busy}</div>}
      {generatedFiles.map(file=><div className="agent-message" key={file.url}><div className="bubble assistant-bubble"><a href={file.url} download={file.name} className="agent-download-link">↓ {lang==='fr'?'Télécharger':'Download'} {file.name}</a></div></div>)}
    </div>

    <form className="chat-form agent-form" onSubmit={send}>
      <input className="agent-file-input" ref={picker} type="file" multiple aria-label={t.attach} accept=".zip,.pdf,.doc,.docx,.txt,.rtf,.csv,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff,.mp4,.mov,.webm,.mp3,.wav,.m4a,application/zip,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/csv,image/*,audio/*,video/*" onChange={handleFileSelection} />
      <button className="agent-attach" type="button" aria-label={t.attach} title={t.attach} onClick={()=>{if(picker.current)picker.current.value='';picker.current?.click();}}><span aria-hidden="true">＋</span></button>
      <textarea className="agent-input" value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder={lang==='fr'?'Message à Dada AI':'Message Dada AI'} rows={1} />
      <button className="send agent-send" type="submit" aria-label={t.send} title={t.send} disabled={busy || (!prompt.trim() && !files.length)}><span aria-hidden="true">↑</span></button>
    </form>
    {files.length > 0 && <div className="agent-pending">{files.map((f,i)=><span key={i}>{String(f?.name||'Fichier joint')} <button type="button" aria-label={lang==='fr'?'Retirer le fichier':'Remove file'} onClick={()=>setFiles(old=>old.filter((_,j)=>j!==i))}>×</button></span>)}</div>}
    {error && <p className="error">{error}</p>}
  </section>;
}
