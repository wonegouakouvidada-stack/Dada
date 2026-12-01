import React, { useMemo, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { Document, Packer, Paragraph, TextRun } from 'docx';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

const labels = {
  fr: {
    title: 'Atelier de fichiers', intro: 'Transformez vos PDF et vos images en quelques clics.',
    pdf: 'Outils PDF', images: 'Outils images', toWord: 'PDF vers Word', merge: 'Fusionner des PDF', split: 'Séparer un PDF', compress: 'Compresser un PDF',
    selectPdf: 'Choisir un ou plusieurs PDF', selectImage: 'Choisir une image', convert: 'Convertir en Word', mergeBtn: 'Fusionner et télécharger', splitBtn: 'Extraire les pages', compressBtn: 'Optimiser et télécharger',
    range: 'Pages à extraire (ex. 1-3,5)', pageHelp: 'Numéros de pages séparés par des virgules ou des intervalles.', quality: 'Qualité de compression', width: 'Largeur (px)', height: 'Hauteur (px)', crop: 'Recadrage (%)', left: 'Gauche', top: 'Haut', cropWidth: 'Largeur', cropHeight: 'Hauteur', imageBtn: 'Traiter et télécharger l’image',
    ready: 'Votre fichier est prêt.', working: 'Traitement en cours…', error: 'Une erreur est survenue. Vérifiez le fichier.', choose: 'Sélectionnez un fichier pour commencer.', pdfOnly: 'Choisissez uniquement des fichiers PDF.', imageOnly: 'Choisissez une image JPG, PNG ou WebP.', note: 'La conversion PDF vers Word récupère le texte. La mise en page complexe, les tableaux et les images peuvent nécessiter des corrections.', compressionNote: 'L’optimisation PDF réduit certains éléments techniques, mais le gain dépend du document.', reset: 'Réinitialiser', free: 'Les fichiers sont traités dans votre navigateur.'
  },
  en: {
    title: 'File workshop', intro: 'Transform your PDFs and images in a few clicks.',
    pdf: 'PDF tools', images: 'Image tools', toWord: 'PDF to Word', merge: 'Merge PDFs', split: 'Split a PDF', compress: 'Compress a PDF',
    selectPdf: 'Choose one or more PDFs', selectImage: 'Choose an image', convert: 'Convert to Word', mergeBtn: 'Merge and download', splitBtn: 'Extract pages', compressBtn: 'Optimize and download',
    range: 'Pages to extract (e.g. 1-3,5)', pageHelp: 'Enter page numbers separated by commas or ranges.', quality: 'Compression quality', width: 'Width (px)', height: 'Height (px)', crop: 'Crop (%)', left: 'Left', top: 'Top', cropWidth: 'Width', cropHeight: 'Height', imageBtn: 'Process and download image',
    ready: 'Your file is ready.', working: 'Processing…', error: 'Something went wrong. Check the file.', choose: 'Select a file to get started.', pdfOnly: 'Choose PDF files only.', imageOnly: 'Choose a JPG, PNG or WebP image.', note: 'PDF to Word extracts text. Complex layouts, tables and images may need manual correction.', compressionNote: 'PDF optimization removes some technical overhead, but results depend on the document.', reset: 'Reset', free: 'Files are processed in your browser.'
  }
};

function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function baseName(file) { return file.name.replace(/\.pdf$/i, ''); }
function parseRanges(input, total) {
  const set = new Set();
  for (const part of input.split(',')) {
    const p = part.trim();
    if (!p) continue;
    const m = p.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) throw new Error('Invalid page range');
    const start = Number(m[1]), end = Number(m[2] || m[1]);
    if (start < 1 || end < start || end > total) throw new Error('Page range out of bounds');
    for (let i = start; i <= end; i++) set.add(i - 1);
  }
  return [...set].sort((a,b)=>a-b);
}

export default function FileTools({ lang = 'fr' }) {
  const t = labels[lang] || labels.fr;
  const [tab,setTab] = useState('pdf');
  const [task,setTask] = useState('word');
  const [pdfs,setPdfs] = useState([]);
  const [imageFile,setImageFile] = useState(null);
  const [range,setRange] = useState('1-1');
  const [quality,setQuality] = useState(75);
  const [width,setWidth] = useState('');
  const [height,setHeight] = useState('');
  const [crop,setCrop] = useState({left:0,top:0,width:100,height:100});
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [error,setError] = useState('');
  const tasks = useMemo(()=>tab==='pdf' ? [{id:'word',label:t.toWord},{id:'merge',label:t.merge},{id:'split',label:t.split},{id:'compress',label:t.compress}] : [],[tab,t]);

  function reset() { setPdfs([]); setImageFile(null); setMessage(''); setError(''); setRange('1-1'); }
  function setPdfFiles(files) {
    const arr=[...files];
    if(arr.some(f=>f.type!=='application/pdf'&&!f.name.toLowerCase().endsWith('.pdf'))) { setError(t.pdfOnly); return; }
    setPdfs(arr); setMessage(''); setError('');
  }
  async function runPdf() {
    setError(''); setMessage('');
    if(!pdfs.length) { setError(t.choose); return; }
    if(task==='merge'&&pdfs.length<2) { setError(t.merge+' : choisissez au moins deux fichiers.'); return; }
    if(task!=='merge'&&pdfs.length!==1) { setError('Choisissez un seul PDF.'); return; }
    setBusy(true);
    try {
      if(task==='word') {
        const data=await pdfs[0].arrayBuffer();
        const pdf=await pdfjsLib.getDocument({data:new Uint8Array(data)}).promise;
        const paragraphs=[];
        for(let i=1;i<=pdf.numPages;i++) {
          const page=await pdf.getPage(i); const content=await page.getTextContent();
          const lines=[]; let lastY=null; let line='';
          for(const item of content.items) {
            if(!('str' in item)) continue;
            const y=Math.round(item.transform?.[5]||0);
            if(lastY!==null&&Math.abs(y-lastY)>4) { if(line.trim()) lines.push(line.trim()); line=''; }
            line += item.str + (item.hasEOL?'\n':' ');
            lastY=y;
          }
          if(line.trim()) lines.push(line.trim());
          if(i>1) paragraphs.push(new Paragraph({children:[new TextRun({text:'',break:1})]}));
          paragraphs.push(new Paragraph({text:'Page '+i,heading:'Heading2'}));
          for(const l of lines) paragraphs.push(new Paragraph({text:l}));
        }
        const doc=new Document({sections:[{children:paragraphs}]});
        const blob=await Packer.toBlob(doc);
        saveBlob(blob,baseName(pdfs[0])+'.docx');
      } else if(task==='merge') {
        const merged=await PDFDocument.create();
        for(const file of pdfs) { const src=await PDFDocument.load(await file.arrayBuffer()); const pages=await merged.copyPages(src,src.getPageIndices()); pages.forEach(p=>merged.addPage(p)); }
        saveBlob(new Blob([await merged.save({useObjectStreams:true})],{type:'application/pdf'}),'dada-world-fusion.pdf');
      } else if(task==='split') {
        const src=await PDFDocument.load(await pdfs[0].arrayBuffer());
        const indices=parseRanges(range,src.getPageCount());
        if(!indices.length) throw new Error('No pages selected');
        const out=await PDFDocument.create(); const pages=await out.copyPages(src,indices); pages.forEach(p=>out.addPage(p));
        saveBlob(new Blob([await out.save({useObjectStreams:true})],{type:'application/pdf'}),baseName(pdfs[0])+'-pages.pdf');
      } else {
        const src=await PDFDocument.load(await pdfs[0].arrayBuffer());
        saveBlob(new Blob([await src.save({useObjectStreams:true,objectsPerTick:50})],{type:'application/pdf'}),baseName(pdfs[0])+'-optimise.pdf');
      }
      setMessage(t.ready);
    } catch(e) { setError(task==='split'&&e.message?e.message:t.error); }
    finally { setBusy(false); }
  }

  async function runImage() {
    setError(''); setMessage('');
    if(!imageFile) { setError(t.choose); return; }
    setBusy(true);
    try {
      const img=new Image(); const url=URL.createObjectURL(imageFile);
      await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=url;});
      const srcW=img.naturalWidth,srcH=img.naturalHeight;
      const sx=Math.round(srcW*Math.max(0,Math.min(99,crop.left))/100), sy=Math.round(srcH*Math.max(0,Math.min(99,crop.top))/100);
      const sw=Math.max(1,Math.min(srcW-sx,Math.round(srcW*Math.max(1,Math.min(100,crop.width))/100)));
      const sh=Math.max(1,Math.min(srcH-sy,Math.round(srcH*Math.max(1,Math.min(100,crop.height))/100)));
      const outW=Math.max(1,Math.min(6000,Number(width)||sw)),outH=Math.max(1,Math.min(6000,Number(height)||Math.round(sh*outW/sw)));
      const canvas=document.createElement('canvas');canvas.width=outW;canvas.height=outH;
      const ctx=canvas.getContext('2d');ctx.drawImage(img,sx,sy,sw,sh,0,0,outW,outH);URL.revokeObjectURL(url);
      const type=imageFile.type==='image/png'?'image/png':'image/jpeg';
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,type,quality/100));
      if(!blob) throw new Error('Image export failed');
      saveBlob(blob,baseName({name:imageFile.name.replace(/\.[^.]+$/,'')})+'-modifiee.'+(type==='image/png'?'png':'jpg'));
      setMessage(t.ready);
    } catch(e) { setError(t.error); }
    finally { setBusy(false); }
  }

  return <section className="tools-panel">
    <div className="tools-heading"><div><p className="eyebrow">DADA WORLD</p><h2>{t.title}</h2><p>{t.intro}</p></div><span className="tools-shield">✦</span></div>
    <div className="tools-tabs"><button className={tab==='pdf'?'active':''} onClick={()=>{setTab('pdf');reset();}}>{t.pdf}</button><button className={tab==='images'?'active':''} onClick={()=>{setTab('images');reset();}}>{t.images}</button></div>
    {tab==='pdf'?<>
      <div className="tools-task-grid">{tasks.map(x=><button key={x.id} className={task===x.id?'selected':''} onClick={()=>{setTask(x.id);reset();}}>{x.label}</button>)}</div>
      <label className="tools-file-label">{t.selectPdf}<input type="file" accept="application/pdf,.pdf" multiple={task==='merge'} onChange={e=>setPdfFiles(e.target.files||[])}/></label>
      {pdfs.length>0&&<p className="tools-file-list">{pdfs.map(f=>f.name).join(' • ')}</p>}
      {task==='split'&&<label className="tools-field">{t.range}<input value={range} onChange={e=>setRange(e.target.value)} placeholder="1-3,5"/><small>{t.pageHelp}</small></label>}
      {task==='compress'&&<p className="tools-note">{t.compressionNote}</p>}
      {task==='word'&&<p className="tools-note">{t.note}</p>}
      <button className="tools-action" disabled={busy} onClick={runPdf}>{busy?t.working:task==='word'?t.convert:task==='merge'?t.mergeBtn:task==='split'?t.splitBtn:t.compressBtn}</button>
    </>:<>
      <label className="tools-file-label">{t.selectImage}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{setImageFile(e.target.files?.[0]||null);setMessage('');setError('');}}/></label>
      {imageFile&&<><p className="tools-file-list">{imageFile.name} · {Math.round(imageFile.size/1024)} Ko</p><div className="tools-fields-grid"><label className="tools-field">{t.width}<input type="number" min="1" max="6000" value={width} onChange={e=>setWidth(e.target.value)}/></label><label className="tools-field">{t.height}<input type="number" min="1" max="6000" value={height} onChange={e=>setHeight(e.target.value)} placeholder="Auto"/></label></div><p className="tools-section-label">{t.crop}</p><div className="tools-fields-grid">{[['left','left'],['top','top'],['width','cropWidth'],['height','cropHeight']].map(([key,label])=><label className="tools-field" key={key}>{t[label]}<input type="number" min="0" max="100" value={crop[key]} onChange={e=>setCrop(v=>({...v,[key]:Number(e.target.value)}))}/></label>)}</div><label className="tools-field">{t.quality} · {quality}%<input type="range" min="20" max="100" value={quality} onChange={e=>setQuality(Number(e.target.value))}/></label></>}
      <button className="tools-action" disabled={busy||!imageFile} onClick={runImage}>{busy?t.working:t.imageBtn}</button>
    </>}
    {error&&<p className="error">{error}</p>}{message&&<p className="tools-success">✓ {message}</p>}
    <p className="tools-privacy">🔒 {t.free}</p>
  </section>;
}
