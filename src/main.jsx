import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { supabase } from './supabase';
import FileManager from './FileManager';
import DadaAI from './DadaAI';
import SubscriptionPanel from './SubscriptionPanel';
import AdminPanel from './AdminPanel';
import ActivityHistory from './ActivityHistory';
import './style.css';
import './agent.css';

const copy = {
  fr: { eyebrow:'VOTRE UNIVERS NUMÉRIQUE', title:'Bienvenue dans', subtitle:'Un espace intelligent pour créer, apprendre et avancer.', intro:'DADA WORLD réunit vos outils numériques et votre assistante Dada AI dans une expérience simple.', email:'Adresse e-mail', password:'Mot de passe', login:'Se connecter', signup:'Créer mon compte', create:'Créer un compte', already:'J’ai déjà un compte', loading:'Chargement…', logout:'Déconnexion', dashboard:'Votre espace', free:'Offre gratuite', error:'Une erreur est survenue.', features:['Assistant intelligent','Outils numériques','Espace personnel'] },
  en: { eyebrow:'YOUR DIGITAL UNIVERSE', title:'Welcome to', subtitle:'A smart space to create, learn and move forward.', intro:'DADA WORLD brings your digital tools and Dada AI assistant together in one simple experience.', email:'Email address', password:'Password', login:'Sign in', signup:'Create my account', create:'Create an account', already:'I already have an account', loading:'Loading…', logout:'Sign out', dashboard:'Your workspace', free:'Free plan', error:'Something went wrong.', features:['AI assistant','Digital tools','Personal workspace'] }
};

function App() {
  const [lang,setLang]=useState('fr'); const t=copy[lang];
  const [session,setSession]=useState(null); const [mode,setMode]=useState('login');
  const [isAdmin,setIsAdmin]=useState(false);
  const [activePage,setActivePage]=useState('ai');
  const [resumeConversationId,setResumeConversationId]=useState(null);
  const [menuOpen,setMenuOpen]=useState(false);
  const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [showPassword,setShowPassword]=useState(false);
  const [busy,setBusy]=useState(false); const [error,setError]=useState('');
  const configured=Boolean(supabase);

  useEffect(()=>{
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(err => console.warn('PWA service worker:', err));
  },[]);

  useEffect(()=>{
    if(!supabase) return;
    supabase.auth.getSession().then(({data})=>setSession(data.session));
    const {data}=supabase.auth.onAuthStateChange((_event,s)=>setSession(s));
    return ()=>data.subscription.unsubscribe();
  },[]);

  useEffect(()=>{
    let active=true;
    if(!session?.user?.id){setIsAdmin(false);return;}
    supabase.rpc('admin_dashboard').then(({data,error})=>{if(active)setIsAdmin(!error&&Boolean(data));});
    return ()=>{active=false};
  },[session?.user?.id]);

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
  async function logout(){await supabase.auth.signOut();setSession(null);}

  return <main className="shell">
    <header className="topbar"><a className="brand" href="#"><img className="brand-logo" src="/dada-world-logo.png" width="150" height="150" alt="DADA WORLD"/><span>DADA <b>WORLD</b></span></a><div className="top-actions"><button className="lang" onClick={()=>setLang(lang==='fr'?'en':'fr')}>{lang.toUpperCase()}⌄</button>{session&&<button className="lang" onClick={logout}>{t.logout}</button>}</div></header>
    {!session?<section className="hero"><div className="intro"><p className="eyebrow">{t.eyebrow}</p><h1>{t.title}<br/><span>DADA WORLD.</span></h1><p className="subtitle">{t.subtitle}</p><p className="description">{t.intro}</p><div className="features">{t.features.map((f,i)=><span key={f}><i>{['✦','◇','◎'][i]}</i>{f}</span>)}</div></div>
      <form className="auth" onSubmit={authenticate}><img className="auth-logo" src="/dada-world-logo.png" width="150" height="150" alt="Logo DADA WORLD"/><p className="eyebrow">{mode==='login'?t.login:t.create}</p><h2>{mode==='login'?'Ravie de vous revoir':t.signup}</h2><label>{t.email}<input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="vous@exemple.com"/></label><label>{t.password}<div className="password-field" style={{display:'flex',alignItems:'center',gap:'8px'}}><input style={{flex:1,minWidth:0}} type={showPassword?'text':'password'} required minLength="6" autoComplete={mode==='login'?'current-password':'new-password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="6 caractères minimum"/><button type="button" className="password-toggle" onClick={()=>setShowPassword(value=>!value)} aria-label={showPassword?(lang==='fr'?'Masquer le mot de passe':'Hide password'):(lang==='fr'?'Afficher le mot de passe':'Show password')} title={showPassword?(lang==='fr'?'Masquer':'Hide'):(lang==='fr'?'Afficher':'Show')}>{showPassword?(lang==='fr'?'Masquer':'Hide'):(lang==='fr'?'Afficher':'Show')}</button></div></label>{error&&<p className="error">{error}</p>}<button className="primary" disabled={busy}>{busy?t.loading:(mode==='login'?t.login:t.signup)} <span>↗</span></button><button type="button" className="switch" onClick={()=>{setMode(mode==='login'?'signup':'login');setError('')}}>{mode==='login'?t.create:t.already}</button>{!configured&&<p className="hint">Ajoutez les paramètres Supabase dans .env pour activer les comptes.</p>}</form>
    </section>:<section className="workspace app-workspace">
      <button className="mobile-menu-toggle" onClick={()=>setMenuOpen(v=>!v)} aria-expanded={menuOpen}>☰ {lang==='fr'?'Menu':'Menu'}</button>
      <aside className={`workspace-sidebar ${menuOpen?'is-open':''}`}>
        <div className="sidebar-brand"><img src="/dada-world-logo.png" alt="" /><span>DADA <b>WORLD</b></span></div>
        <p className="sidebar-label">{lang==='fr'?'ESPACE PERSONNEL':'WORKSPACE'}</p>
        <button className={activePage==='ai'?'active':''} onClick={()=>{setActivePage('ai');setMenuOpen(false)}}><span>✦</span>Dada AI</button>
        <button className={activePage==='files'?'active':''} onClick={()=>{setActivePage('files');setMenuOpen(false)}}><span>▤</span>{lang==='fr'?'Mes fichiers':'My files'}</button>
        <button className={activePage==='subscription'?'active':''} onClick={()=>{setActivePage('subscription');setMenuOpen(false)}}><span>◇</span>{lang==='fr'?'Abonnement':'Subscription'}</button>
        <button className={activePage==='history'?'active':''} onClick={()=>{setActivePage('history');setMenuOpen(false)}}><span>◷</span>{lang==='fr'?'Historique':'History'}</button>
        {isAdmin&&<><p className="sidebar-label admin-label">{lang==='fr'?'GESTION':'MANAGEMENT'}</p><button className={activePage==='admin'?'active admin-active':''} onClick={()=>{setActivePage('admin');setMenuOpen(false)}}><span>⚙</span>{lang==='fr'?'Administration':'Admin'}</button></>}
        <div className="sidebar-bottom"><span className="user-avatar">{(session.user.email||'U').slice(0,1).toUpperCase()}</span><span className="sidebar-user">{session.user.email}</span></div>
      </aside>
      <div className="workspace-main">
        <div className="workspace-topline"><div><p className="eyebrow">DADA WORLD</p><h1>{({ai:'Dada AI',files:lang==='fr'?'Mes fichiers':'My files',subscription:lang==='fr'?'Mon abonnement':'My subscription',history:lang==='fr'?'Mon historique':'My history',admin:lang==='fr'?'Administration':'Administration'})[activePage]}</h1></div><span className="pill">{t.free}</span></div>
        {activePage==='ai'&&<DadaAI session={session} lang={lang} conversationToOpen={resumeConversationId} onConversationOpened={()=>setResumeConversationId(null)}/>}
        {activePage==='files'&&<FileManager session={session} lang={lang}/>}
        {activePage==='subscription'&&<SubscriptionPanel lang={lang}/>}
        {activePage==='history'&&<ActivityHistory session={session} lang={lang} onOpenConversation={(id)=>{setResumeConversationId(id);setActivePage('ai');}}/>}
        {activePage==='admin'&&isAdmin&&<AdminPanel lang={lang}/>}
      </div>
    </section>}
    <footer>© {new Date().getFullYear()} DADA WORLD <span>•</span> Made for possibilities</footer>
  </main>;
}
createRoot(document.getElementById('root')).render(<App/>);