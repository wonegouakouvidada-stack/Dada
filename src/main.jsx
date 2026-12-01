import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { supabase } from './supabase';
import './style.css';

const copy = {
  fr: { eyebrow:'VOTRE UNIVERS NUMÉRIQUE', title:'Bienvenue dans', subtitle:'Un espace intelligent pour créer, apprendre et avancer.', intro:'DADA WORLD réunit vos outils numériques et votre assistante Dada AI dans une expérience simple.', email:'Adresse e-mail', password:'Mot de passe', login:'Se connecter', signup:'Créer mon compte', create:'Créer un compte', already:'J’ai déjà un compte', loading:'Chargement…', logout:'Déconnexion', dashboard:'Votre espace', free:'Offre gratuite', assistant:'Dada AI', welcome:'Bonjour ! Je suis Dada AI. Comment puis-je vous aider aujourd’hui ?', placeholder:'Posez votre question à Dada AI…', send:'Envoyer', error:'Une erreur est survenue.', features:['Assistant intelligent','Outils numériques','Espace personnel'] },
  en: { eyebrow:'YOUR DIGITAL UNIVERSE', title:'Welcome to', subtitle:'A smart space to create, learn and move forward.', intro:'DADA WORLD brings your digital tools and Dada AI assistant together in one simple experience.', email:'Email address', password:'Password', login:'Sign in', signup:'Create my account', create:'Create an account', already:'I already have an account', loading:'Loading…', logout:'Sign out', dashboard:'Your workspace', free:'Free plan', assistant:'Dada AI', welcome:'Hello! I’m Dada AI. How can I help you today?', placeholder:'Ask Dada AI a question…', send:'Send', error:'Something went wrong.', features:['AI assistant','Digital tools','Personal workspace'] }
};

function App() {
  const [lang,setLang]=useState('fr'); const t=copy[lang];
  const [session,setSession]=useState(null); const [mode,setMode]=useState('login');
  const [email,setEmail]=useState(''); const [password,setPassword]=useState('');
  const [busy,setBusy]=useState(false); const [error,setError]=useState('');
  const [question,setQuestion]=useState(''); const [messages,setMessages]=useState([]); const [sending,setSending]=useState(false);
  const configured=Boolean(supabase);

  useEffect(()=>{
    if(!supabase) return;
    supabase.auth.getSession().then(({data})=>setSession(data.session));
    const {data}=supabase.auth.onAuthStateChange((_event,s)=>setSession(s));
    return ()=>data.subscription.unsubscribe();
  },[]);

  async function authenticate(e){
    e.preventDefault(); setError('');
    if(!supabase){setError('Configurez les clés Supabase dans le fichier .env.');return;}
    setBusy(true);
    try{
      const result=mode==='login'
        ? await supabase.auth.signInWithPassword({email,password})
        : await supabase.auth.signUp({email,password});
      if(result.error) throw result.error;
      if(mode==='signup'&&!result.data.session) setError('Vérifiez votre e-mail pour confirmer votre inscription.');
      if(result.data.session) setSession(result.data.session);
    }catch(err){setError(err.message||t.error);}finally{setBusy(false);}
  }
  async function logout(){await supabase.auth.signOut();setSession(null);setMessages([]);}
  async function send(e){
    e.preventDefault(); const text=question.trim(); if(!text||!session)return;
    setQuestion(''); setError(''); const prior=[...messages,{role:'user',content:text}]; setMessages(prior); setSending(true);
    try{
      const configuredApi=import.meta.env.VITE_API_URL;
      if(!configuredApi) throw new Error(lang==='fr'?'L’adresse de l’API n’est pas configurée.':'The API address is not configured.');
      const api=configuredApi.replace(new RegExp('/+;
      const res=await fetch(`${api}/api/ai/chat`,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json','Authorization':`Bearer ${session.access_token}`},body:JSON.stringify({message:text,language:lang})});
      const data=await res.json().catch(()=>({}));
      if(!res.ok)throw new Error(data.detail||data.error||t.error);
      if(typeof data.reply!=='string')throw new Error(t.error);
      setMessages([...prior,{role:'assistant',content:data.reply}]);
    }catch(err){setError(err.message||t.error);}finally{setSending(false);}
  }
  return <main className="shell">
    <header className="topbar"><a className="brand" href="#"><span className="mark">D</span>DADA <b>WORLD</b></a><div className="top-actions"><button className="lang" onClick={()=>setLang(lang==='fr'?'en':'fr')}>{lang.toUpperCase()}⌄</button>{session&&<button className="lang" onClick={logout}>{t.logout}</button>}</div></header>
    {!session?<section className="hero"><div className="intro"><p className="eyebrow">{t.eyebrow}</p><h1>{t.title}<br/><span>DADA WORLD.</span></h1><p className="subtitle">{t.subtitle}</p><p className="description">{t.intro}</p><div className="features">{t.features.map((f,i)=><span key={f}><i>{['✦','◇','◎'][i]}</i>{f}</span>)}</div></div>
      <form className="auth" onSubmit={authenticate}><div className="mark large">D</div><p className="eyebrow">{mode==='login'?t.login:t.create}</p><h2>{mode==='login'?'Ravie de vous revoir':t.signup}</h2><label>{t.email}<input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="vous@exemple.com"/></label><label>{t.password}<input type="password" required minLength="6" autoComplete={mode==='login'?'current-password':'new-password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="6 caractères minimum"/></label>{error&&<p className="error">{error}</p>}<button className="primary" disabled={busy}>{busy?t.loading:(mode==='login'?t.login:t.signup)} <span>↗</span></button><button type="button" className="switch" onClick={()=>{setMode(mode==='login'?'signup':'login');setError('')}}>{mode==='login'?t.create:t.already}</button>{!configured&&<p className="hint">Ajoutez les paramètres Supabase dans .env pour activer les comptes.</p>}</form>
    </section>:<section className="workspace"><div className="workspace-head"><div><p className="eyebrow">DADA WORLD</p><h1>{t.dashboard}</h1></div><span className="pill">{t.free}</span></div><div className="assistant"><div className="assistant-head"><div className="avatar">✦</div><div><h2>{t.assistant}</h2><p>Votre assistante intelligente</p></div><span className="online"/></div><div className="chat">{messages.length===0&&<div className="bubble assistant-bubble">{t.welcome}</div>}{messages.map((m,i)=><div key={i} className={`bubble ${m.role==='user'?'user-bubble':'assistant-bubble'}`}>{m.content}</div>)}{sending&&<div className="bubble assistant-bubble">Dada AI…</div>}</div><form className="chat-form" onSubmit={send}><input value={question} onChange={e=>setQuestion(e.target.value)} placeholder={t.placeholder}/><button className="send" disabled={sending||!question.trim()}>{t.send} ↗</button></form>{error&&<p className="error">{error}</p>}</div></section>}
    <footer>© {new Date().getFullYear()} DADA WORLD <span>•</span> Made for possibilities</footer>
  </main>;
}
createRoot(document.getElementById('root')).render(<App/>);
),'');
      const res=await fetch(`${api}/api/ai/chat`,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json','Authorization':`Bearer ${session.access_token}`},body:JSON.stringify({message:text,language:lang})});
      const data=await res.json().catch(()=>({}));
      if(!res.ok)throw new Error(data.detail||data.error||t.error);
      if(typeof data.reply!=='string')throw new Error(t.error);
      setMessages([...prior,{role:'assistant',content:data.reply}]);
    }catch(err){setError(err.message||t.error);}finally{setSending(false);}
  }
  return <main className="shell">
    <header className="topbar"><a className="brand" href="#"><span className="mark">D</span>DADA <b>WORLD</b></a><div className="top-actions"><button className="lang" onClick={()=>setLang(lang==='fr'?'en':'fr')}>{lang.toUpperCase()}⌄</button>{session&&<button className="lang" onClick={logout}>{t.logout}</button>}</div></header>
    {!session?<section className="hero"><div className="intro"><p className="eyebrow">{t.eyebrow}</p><h1>{t.title}<br/><span>DADA WORLD.</span></h1><p className="subtitle">{t.subtitle}</p><p className="description">{t.intro}</p><div className="features">{t.features.map((f,i)=><span key={f}><i>{['✦','◇','◎'][i]}</i>{f}</span>)}</div></div>
      <form className="auth" onSubmit={authenticate}><div className="mark large">D</div><p className="eyebrow">{mode==='login'?t.login:t.create}</p><h2>{mode==='login'?'Ravie de vous revoir':t.signup}</h2><label>{t.email}<input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="vous@exemple.com"/></label><label>{t.password}<input type="password" required minLength="6" autoComplete={mode==='login'?'current-password':'new-password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="6 caractères minimum"/></label>{error&&<p className="error">{error}</p>}<button className="primary" disabled={busy}>{busy?t.loading:(mode==='login'?t.login:t.signup)} <span>↗</span></button><button type="button" className="switch" onClick={()=>{setMode(mode==='login'?'signup':'login');setError('')}}>{mode==='login'?t.create:t.already}</button>{!configured&&<p className="hint">Ajoutez les paramètres Supabase dans .env pour activer les comptes.</p>}</form>
    </section>:<section className="workspace"><div className="workspace-head"><div><p className="eyebrow">DADA WORLD</p><h1>{t.dashboard}</h1></div><span className="pill">{t.free}</span></div><div className="assistant"><div className="assistant-head"><div className="avatar">✦</div><div><h2>{t.assistant}</h2><p>Votre assistante intelligente</p></div><span className="online"/></div><div className="chat">{messages.length===0&&<div className="bubble assistant-bubble">{t.welcome}</div>}{messages.map((m,i)=><div key={i} className={`bubble ${m.role==='user'?'user-bubble':'assistant-bubble'}`}>{m.content}</div>)}{sending&&<div className="bubble assistant-bubble">Dada AI…</div>}</div><form className="chat-form" onSubmit={send}><input value={question} onChange={e=>setQuestion(e.target.value)} placeholder={t.placeholder}/><button className="send" disabled={sending||!question.trim()}>{t.send} ↗</button></form>{error&&<p className="error">{error}</p>}</div></section>}
    <footer>© {new Date().getFullYear()} DADA WORLD <span>•</span> Made for possibilities</footer>
  </main>;
}
createRoot(document.getElementById('root')).render(<App/>);
