import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';

export async function logActivity(userId, actionType, title, details = '', metadata = {}) {
  if (!supabase || !userId || !title) return;
  try {
    const safeMetadata = {};
    for (const [key, value] of Object.entries(metadata || {})) {
      if (/password|token|secret|key|authorization|payment|card|email|phone/i.test(key)) continue;
      if (['string','number','boolean'].includes(typeof value)) safeMetadata[key] = String(value).slice(0, 160);
    }
    await supabase.from('activity_history').insert({
      user_id: userId, action_type: actionType, title: String(title).slice(0,160),
      details: String(details || '').slice(0,500), metadata: safeMetadata
    });
  } catch (error) {
    console.warn('Historique non enregistré:', error);
  }
}

export default function ActivityHistory({ session, lang='fr' }) {
  const fr = lang === 'fr';
  const [items,setItems] = useState([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [deleting,setDeleting] = useState(false);
  const load = useCallback(async () => {
    if (!session?.user?.id) return;
    setLoading(true); setError('');
    const { data, error: queryError } = await supabase.from('activity_history')
      .select('id,action_type,title,details,created_at')
      .eq('user_id',session.user.id).order('created_at',{ascending:false}).limit(200);
    if (queryError) setError(queryError.message);
    else setItems(data || []);
    setLoading(false);
  },[session?.user?.id]);
  useEffect(()=>{load()},[load]);
  async function clearHistory() {
    if (!window.confirm(fr ? 'Supprimer tout votre historique ? Cette action est irréversible.' : 'Delete your entire history? This cannot be undone.')) return;
    setDeleting(true);
    const { error: deleteError } = await supabase.from('activity_history').delete().eq('user_id',session.user.id);
    if (deleteError) setError(deleteError.message); else setItems([]);
    setDeleting(false);
  }
  const labels = {ai_request:fr?'Demande à Dada AI':'Dada AI request',ai_result:fr?'Réponse de Dada AI':'Dada AI result',file_upload:fr?'Fichier envoyé':'File uploaded',file_download:fr?'Fichier téléchargé':'File downloaded',file_delete:fr?'Fichier supprimé':'File deleted',subscription_request:fr?'Demande d’abonnement':'Subscription request',account_event:fr?'Compte':'Account',document_tool:fr?'Outil documentaire':'Document tool'};
  return <section id="history" className="history-panel">
    <div className="history-head"><div><p className="eyebrow">DADA WORLD</p><h2>{fr?'Mon historique':'My history'}</h2><p>{fr?'Retrouvez vos activités récentes sur DADA WORLD.':'Review your recent activity on DADA WORLD.'}</p></div><button className="files-refresh" onClick={load}>{fr?'Actualiser':'Refresh'}</button></div>
    <div className="history-actions"><span>{fr?'Les 200 activités les plus récentes':'Your 200 most recent activities'}</span><button onClick={clearHistory} disabled={deleting || !items.length}>{fr?'Effacer mon historique':'Clear my history'}</button></div>
    {loading?<p className="files-empty">{fr?'Chargement…':'Loading…'}</p>:error?<p className="error">{error}</p>:!items.length?<p className="files-empty">{fr?'Aucune activité enregistrée pour le moment.':'No activity recorded yet.'}</p>:<div className="history-list">{items.map(item=><article className="history-item" key={item.id}><span className="history-dot">•</span><div><strong>{item.title}</strong><p>{labels[item.action_type] || item.action_type}{item.details?' · '+item.details:''}</p><time><span>{new Date(item.created_at).toLocaleDateString(fr?'fr-FR':'en-CA',{day:'2-digit',month:'long',year:'numeric'})}</span><b>{new Date(item.created_at).toLocaleTimeString(fr?'fr-FR':'en-CA',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}</b></time></div></article>)}</div>}
    <p className="history-privacy">{fr?'Votre historique est privé et accessible uniquement depuis votre compte.':'Your history is private and accessible only from your account.'}</p>
  </section>;
}
