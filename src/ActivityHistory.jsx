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

export default function ActivityHistory({ session, lang='fr', onOpenConversation }) {
  const fr = lang === 'fr';
  const [items,setItems] = useState([]);
  const [conversations,setConversations] = useState([]);
  const [conversationsLoading,setConversationsLoading] = useState(true);
  const [conversationError,setConversationError] = useState('');
  const conversationApi = (import.meta.env.VITE_FILES_API_URL || 'https://dada-world-api.dada-world.workers.dev').replace(/\/+$/, '');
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
  useEffect(()=>{
    let active=true;
    setConversationsLoading(true);
    setConversationError('');
    (async()=>{
      if(!session?.access_token){setConversationsLoading(false);return;}
      let lastError=null;
      for(let attempt=0;attempt<3 && active;attempt++){
        try{
          const response=await fetch(conversationApi+'/api/conversations',{
            headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'
          });
          const data=await response.json().catch(()=>({}));
          if(!response.ok) throw new Error(data.error||'Chargement impossible ('+response.status+').');
          if(active){setConversations(data.conversations||[]);setConversationError('');}
          lastError=null;
          break;
        }catch(error){
          lastError=error;
          if(attempt<2) await new Promise(resolve=>setTimeout(resolve,700*(attempt+1)));
        }
      }
      if(active && lastError) setConversationError((lastError.message||'Impossible de charger les conversations.')+' Réessayez dans un instant.');
      if(active) setConversationsLoading(false);
    })();
    return ()=>{active=false};
  },[session?.access_token]);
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
    <div className="history-conversations">
      <h3>{fr?'Mes discussions avec Dada AI':'My Dada AI conversations'}</h3>
      {conversationsLoading?<p className="files-empty">{fr?'Chargement des discussions…':'Loading conversations…'}</p>:conversationError?<p className="error">{conversationError}</p>:!conversations.length?<p className="files-empty">{fr?'Aucune discussion sauvegardée pour le moment.':'No saved conversations yet.'}</p>:
        <div className="history-conversation-list">{conversations.map(chat=><button type="button" className="history-conversation" key={chat.id} onClick={()=>{
            try { localStorage.setItem('dada-world-active-conversation:'+session.user.id,chat.id); } catch {}
            onOpenConversation?.(chat.id);
          }}>
          <span className="history-chat-icon">✦</span><span className="history-chat-copy"><strong>{chat.title|| (fr?'Nouvelle discussion':'New conversation')}</strong><small>{chat.message_count||0} {fr?'messages':'messages'} · {new Date(chat.updated_at||chat.created_at).toLocaleString(fr?'fr-FR':'en-CA',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}</small></span><span className="history-chat-arrow">›</span>
        </button>)}</div>}
    </div>
    <div className="history-actions"><span>{fr?'Les 200 activités les plus récentes':'Your 200 most recent activities'}</span><button onClick={clearHistory} disabled={deleting || !items.length}>{fr?'Effacer mon historique':'Clear my history'}</button></div>
    {loading?<p className="files-empty">{fr?'Chargement…':'Loading…'}</p>:error?<p className="error">{error}</p>:!items.length?<p className="files-empty">{fr?'Aucune activité enregistrée pour le moment.':'No activity recorded yet.'}</p>:<div className="history-list">{items.map(item=><article className="history-item" key={item.id}><span className="history-dot">•</span><div><strong>{item.title}</strong><p>{labels[item.action_type] || item.action_type}{item.details?' · '+item.details:''}</p><time><span>{new Date(item.created_at).toLocaleDateString(fr?'fr-FR':'en-CA',{day:'2-digit',month:'long',year:'numeric'})}</span><b>{new Date(item.created_at).toLocaleTimeString(fr?'fr-FR':'en-CA',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}</b></time></div></article>)}</div>}
    <p className="history-privacy">{fr?'Votre historique est privé et accessible uniquement depuis votre compte.':'Your history is private and accessible only from your account.'}</p>
  </section>;
}
