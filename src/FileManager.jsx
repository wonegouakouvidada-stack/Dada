import React, { useCallback, useEffect, useRef, useState } from 'react';
import { logActivity } from './ActivityHistory';

const API = (import.meta.env.VITE_FILES_API_URL || 'https://dada-world-api.dada-world.workers.dev').replace(/\/+$/, '');
const labels = {
  fr: { title:'Mes fichiers', desc:'Un espace privé pour vos documents et images.', upload:'Choisir un fichier', uploading:'Envoi en cours…', empty:'Aucun fichier pour le moment.', refresh:'Actualiser', download:'Télécharger', remove:'Supprimer', used:'Espace utilisé', free:'Gratuit', premium:'Premium', allowed:'Formats acceptés : ZIP, PDF, DOC, DOCX, TXT, CSV, RTF, images, audio et vidéo.', failed:'Une erreur est survenue.', confirm:'Supprimer ce fichier ?', loading:'Chargement…' },
  en: { title:'My files', desc:'A private space for your documents and images.', upload:'Choose a file', uploading:'Uploading…', empty:'No files yet.', refresh:'Refresh', download:'Download', remove:'Delete', used:'Storage used', free:'Free', premium:'Premium', allowed:'Accepted formats: ZIP, PDF, DOC, DOCX, TXT, CSV, RTF, images, audio and video.', failed:'Something went wrong.', confirm:'Delete this file?', loading:'Loading…' }
};
const sizeText = n => { const b=Number(n)||0; return b<1024*1024 ? (b/1024).toFixed(0)+' Ko' : (b/1024/1024).toFixed(1)+' Mo'; };
const dateText = (value, lang) => { const d=new Date(value); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(lang==='fr'?'fr-FR':'en-CA'); };
const mimeFor = name => ({zip:'application/zip',pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',txt:'text/plain',csv:'text/csv',rtf:'application/rtf',gif:'image/gif',bmp:'image/bmp',tif:'image/tiff',tiff:'image/tiff',mp4:'video/mp4',mov:'video/quicktime',webm:'video/webm',mp3:'audio/mpeg',wav:'audio/wav',m4a:'audio/mp4'})[name.split('.').pop().toLowerCase()] || 'application/octet-stream';

export default function FileManager({ session, lang='fr' }) {
  const t=labels[lang]||labels.fr;
  const [files,setFiles]=useState([]),[quota,setQuota]=useState(null),[busy,setBusy]=useState(false);
  const [progress,setProgress]=useState(0),[message,setMessage]=useState(''),[loading,setLoading]=useState(true);
  const input=useRef(null);
  const headers={Authorization:'Bearer '+session.access_token};
  const load=useCallback(async()=>{
    setLoading(true);setMessage('');
    try{
      const [f,q]=await Promise.all([
        fetch(API+'/api/files',{headers}),
        fetch(API+'/api/files/quota',{headers})
      ]);
      const fd=await f.json(),qd=await q.json();
      if(!f.ok)throw new Error(fd.error||t.failed);
      if(!q.ok)throw new Error(qd.error||t.failed);
      setFiles(fd.files||[]);setQuota(qd);
    }catch(e){setMessage(e.message||t.failed)}finally{setLoading(false)}
  },[session.access_token,lang]);
  useEffect(()=>{load()},[load]);
  function upload(file){
    if(!file)return;
    setBusy(true);setProgress(0);setMessage('');
    const xhr=new XMLHttpRequest();
    xhr.open('POST',API+'/api/files');
    xhr.setRequestHeader('Authorization','Bearer '+session.access_token);
    xhr.setRequestHeader('Content-Type',file.type||mimeFor(file.name));
    const asciiName=file.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9._ -]/g,'_');
    xhr.setRequestHeader('X-File-Name',asciiName);
    xhr.upload.onprogress=e=>{if(e.lengthComputable)setProgress(Math.round(e.loaded/e.total*100))};
    xhr.onload=()=>{let data={};try{data=JSON.parse(xhr.responseText)}catch{};if(xhr.status>=200&&xhr.status<300){setMessage('');logActivity(session?.user?.id,'file_upload',lang==='fr'?'Fichier envoyé':'File uploaded',file.name);load()}else setMessage(data.error||t.failed);setBusy(false);setProgress(0);if(input.current)input.current.value=''};
    xhr.onerror=()=>{setMessage(lang==='fr'?'Connexion au service de fichiers impossible. Vérifiez le réseau et les autorisations du service.':'Could not connect to file storage. Check the network and service permissions.');setBusy(false);setProgress(0)};
    xhr.ontimeout=()=>{setMessage(lang==='fr'?'Le délai d’envoi est dépassé. Réessayez avec un fichier plus petit.':'Upload timed out. Try a smaller file.');setBusy(false);setProgress(0)};
    xhr.timeout=120000;
    xhr.send(file);
  }
  async function download(file){
    try{const r=await fetch(API+'/api/files/'+file.id,{headers});if(!r.ok)throw new Error(t.failed);const blob=await r.blob();const href=URL.createObjectURL(blob);const a=document.createElement('a');a.href=href;a.download=file.original_name;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(href);await logActivity(session?.user?.id,'file_download',lang==='fr'?'Fichier téléchargé':'File downloaded',file.original_name)}catch(e){setMessage(e.message||t.failed)}
  }
  async function remove(file){
    if(!window.confirm(t.confirm))return;
    try{const r=await fetch(API+'/api/files/'+file.id,{method:'DELETE',headers});const d=await r.json();if(!r.ok)throw new Error(d.error||t.failed);await logActivity(session?.user?.id,'file_delete',lang==='fr'?'Fichier supprimé':'File deleted',file.original_name);await load()}catch(e){setMessage(e.message||t.failed)}
  }
  const percent=quota?Math.min(100,quota.used_bytes/quota.quota_bytes*100):0;
  return <section id="files" className="files-panel">
    <div className="files-head"><div><p className="eyebrow">DADA WORLD</p><h2>{t.title}</h2><p>{t.desc}</p></div><button className="files-refresh" onClick={load}>{t.refresh}</button></div>
    <div className="storage-meter"><div className="storage-label"><strong>{t.used}</strong><span>{quota?sizeText(quota.used_bytes)+' / '+sizeText(quota.quota_bytes):t.loading} · {quota?.plan==='premium'?t.premium:t.free}</span></div><div className="meter-track"><span style={{width:percent+'%'}}/></div></div>
    <div className="files-actions"><input className="files-file-input" ref={input} type="file" accept=".zip,.pdf,.doc,.docx,.txt,.csv,.rtf,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff,.mp4,.mov,.webm,.mp3,.wav,.m4a" onChange={e=>upload(e.target.files?.[0])}/><button className="files-upload" disabled={busy} onClick={()=>input.current?.click()}>{busy?t.uploading:t.upload}</button><small>{t.allowed}</small></div>
    {busy&&<div className="upload-progress"><div style={{width:progress+'%'}}/></div>}
    {message&&<p className="error">{message}</p>}
    {loading?<p className="files-empty">{t.loading}</p>:files.length===0?<p className="files-empty">{t.empty}</p>:<div className="file-list">{files.map(f=><div className="file-row" key={f.id}><div className="file-type">{String(f.extension||'FILE').toUpperCase()}</div><div className="file-info"><strong>{f.original_name}</strong><span>{sizeText(f.size_bytes)} · {dateText(f.created_at,lang)}</span></div><button onClick={()=>download(f)}>{t.download}</button><button className="file-delete" onClick={()=>remove(f)}>{t.remove}</button></div>)}</div>}
  </section>;
}
