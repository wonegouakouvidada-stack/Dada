import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';

export default function AdminPanel({ lang='fr' }) {
  const fr=lang==='fr';
  const [data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[allowed,setAllowed]=useState(true);
  const [prices,setPrices]=useState({premium_weekly:{amount:'',currency:'XOF'},premium_monthly:{amount:'',currency:'XOF'},premium_yearly:{amount:'',currency:'XOF'}});
  const [email,setEmail]=useState(''),[plan,setPlan]=useState('premium_weekly'),[provider,setProvider]=useState('whatsapp');
  const load=useCallback(async()=>{
    setBusy(true);setError('');
    const {data,error}=await supabase.rpc('admin_dashboard');
    if(error){setData(null);if(error.code==='42501'||/administrateur|permission denied/i.test(error.message||'')){setAllowed(false);setError('')}else setError(error.message)}
    else {
      setData(data);
      const next={};
      for(const p of data.plans||[]) if(p.code!=='free') next[p.code]={amount:p.price_minor==null?'':String(p.price_minor),currency:p.currency||'XOF'};
      setPrices(old=>({...old,...next}));
    }
    setBusy(false);
  },[]);
  useEffect(()=>{load()},[load]);
  async function savePrice(code){
    setNotice('');setError('');
    const p=prices[code];
    const amount=Number(p.amount);
    if(!Number.isSafeInteger(amount)||amount<=0){setError(fr?'Saisissez un prix entier supérieur à zéro.':'Enter a whole-number price greater than zero.');return}
    const {error}=await supabase.rpc('admin_set_plan_price',{p_plan_code:code,p_price_minor:amount,p_currency:p.currency.toUpperCase()});
    if(error){setError(error.message);return}
    setNotice(fr?'Tarif enregistré.':'Price saved.');await load();
  }
  async function activate(e){
    e.preventDefault();setNotice('');setError('');
    const {data,error}=await supabase.rpc('admin_activate_subscription',{p_user_email:email.trim(),p_plan_code:plan,p_provider:provider});
    if(error){setError(error.message);return}
    setNotice((fr?'Abonnement activé pour ':'Subscription activated for ')+data.email);setEmail('');await load();
  }
  if(!allowed)return null;
  return <section id="admin" className="admin-panel">
    <div className="admin-head"><div><p className="eyebrow">DADA WORLD · ADMIN</p><h2>{fr?'Administration':'Administration'}</h2><p>{fr?'Gestion des offres, des membres et des paiements confirmés.':'Manage plans, members and confirmed payments.'}</p></div><button className="files-refresh" onClick={load} disabled={busy}>{fr?'Actualiser':'Refresh'}</button></div>
    {error&&<p className="error">{error}</p>}{notice&&<p className="admin-notice">{notice}</p>}
    {!data?<p>{busy?(fr?'Chargement…':'Loading…'):(fr?'Accès administrateur non disponible. Vérifiez que votre e-mail est autorisé et confirmé.':'Admin access unavailable. Check that your email is allowlisted and verified.')}</p>:<>
      <div className="admin-stats"><span><b>{data.users?.length||0}</b>{fr?' membres':' members'}</span><span><b>{data.subscriptions?.filter(s=>s.status==='active').length||0}</b>{fr?' abonnements actifs':' active subscriptions'}</span><span><b>{data.payments?.length||0}</b>{fr?' paiements':' payments'}</span></div>
      <h3>{fr?'Tarifs des abonnements':'Subscription prices'}</h3>
      {(data.plans||[]).filter(p=>p.code!=='free').map(p=><div className="admin-price" key={p.code}>
        <strong>{p.code==='premium_weekly'?(fr?'Premium hebdomadaire':'Weekly Premium'):p.code==='premium_monthly'?(fr?'Premium mensuel':'Monthly Premium'):(fr?'Premium annuel':'Yearly Premium')}</strong>
        <input aria-label="Prix" inputMode="numeric" value={prices[p.code]?.amount??''} onChange={e=>setPrices(old=>({...old,[p.code]:{...old[p.code],amount:e.target.value}}))} placeholder={fr?'Prix':'Price'}/>
        <input aria-label="Devise" maxLength="3" value={prices[p.code]?.currency??'XOF'} onChange={e=>setPrices(old=>({...old,[p.code]:{...old[p.code],currency:e.target.value.toUpperCase()}}))}/>
        <button onClick={()=>savePrice(p.code)}>{fr?'Enregistrer':'Save'}</button>
        <small>{p.is_active?(fr?'Actif':'Active'):(fr?'En attente de tarif':'Awaiting price')}</small>
      </div>)}
      <h3>{fr?'Activer un abonnement après vérification du paiement':'Activate a subscription after payment verification'}</h3>
      <form className="admin-activate" onSubmit={activate}>
        <input type="email" required placeholder="client@exemple.com" value={email} onChange={e=>setEmail(e.target.value)}/>
        <select value={plan} onChange={e=>setPlan(e.target.value)}><option value="premium_weekly">{fr?'Premium hebdomadaire':'Weekly Premium'}</option><option value="premium_monthly">{fr?'Premium mensuel':'Monthly Premium'}</option><option value="premium_yearly">{fr?'Premium annuel':'Yearly Premium'}</option></select>
        <select value={provider} onChange={e=>setProvider(e.target.value)}><option value="whatsapp">WhatsApp</option><option value="fedapay">FedaPay</option></select>
        <button type="submit">{fr?'Confirmer le paiement et activer':'Confirm payment and activate'}</button>
      </form>
      <h3>{fr?'Membres récents':'Recent members'}</h3>
      <div className="admin-list">{(data.users||[]).slice(0,30).map(u=><div key={u.id}><span>{u.email}</span><small>{u.display_name||''}</small></div>)}</div>
      <h3>{fr?'Abonnements récents':'Recent subscriptions'}</h3>
      <div className="admin-list">{(data.subscriptions||[]).slice(0,30).map(s=><div key={s.id}><span>{s.email} · {s.plan_code}</span><small>{s.status} · {s.provider||'—'}</small></div>)}</div>
    </>}
  </section>;
}
