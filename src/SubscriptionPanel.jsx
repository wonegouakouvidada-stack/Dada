import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { logActivity } from './ActivityHistory';

const PHONE = '22897159944';
export default function SubscriptionPanel({ lang='fr' }) {
  const [plan,setPlan]=useState('premium_weekly');
  const [plans,setPlans]=useState([]);
  useEffect(()=>{supabase.from('plans').select('code,name,billing_interval,price_minor,currency').eq('is_active',true).neq('code','free').order('sort_order').then(({data})=>{if(data)setPlans(data)})},[]);
  const fr=lang==='fr';
  const selectedPlan=plans.find(p=>p.code===plan);
  const planLabel=selectedPlan ? (selectedPlan.name?.[fr?'fr':'en'] || selectedPlan.code) : plan;
  const priceLabel=selectedPlan?.price_minor!=null ? new Intl.NumberFormat(fr?'fr-FR':'en-US').format(selectedPlan.price_minor)+' '+(selectedPlan.currency||'XOF') : '';
  const message=fr
    ? `Bonjour DADA WORLD, je souhaite m'abonner à l'offre ${planLabel}${priceLabel?' ('+priceLabel+')':''}. Merci de confirmer le tarif et les modalités de paiement WhatsApp.`
    : `Hello DADA WORLD, I would like to subscribe to ${planLabel}${priceLabel?' ('+priceLabel+')':''}. Please confirm the price and WhatsApp payment instructions.`;
  const url='https://wa.me/'+PHONE+'?text='+encodeURIComponent(message);
  return <section id="subscription" className="subscription-panel">
    <div><p className="eyebrow">DADA WORLD</p><h2>{fr?'Choisir un abonnement':'Choose a subscription'}</h2>
      <p>{fr?'Demandez votre abonnement directement à notre équipe sur WhatsApp. Votre accès Premium sera activé après vérification du paiement.':'Request your subscription directly from our team on WhatsApp. Premium access is activated after payment verification.'}</p>
    </div>
    <label className="subscription-select">{fr?'Formule souhaitée':'Preferred plan'}
      <select value={plan} onChange={e=>setPlan(e.target.value)}>
        {plans.map(p=><option key={p.code} value={p.code}>{p.name?.[fr?'fr':'en']||p.code} — {p.price_minor!=null?new Intl.NumberFormat(fr?'fr-FR':'en-US').format(p.price_minor)+' '+(p.currency||'XOF'):(fr?'Prix à confirmer':'Price to confirm')}</option>)}
      </select>
    </label>
    <a className="subscription-whatsapp" href={url} target="_blank" rel="noopener noreferrer" onClick={async()=>{const {data}=await supabase.auth.getSession();await logActivity(data.session?.user?.id,"subscription_request",fr?"Demande d’abonnement":"Subscription request",planLabel)}}>{fr?'Demander via WhatsApp':'Request via WhatsApp'} ↗</a>
    <p className="subscription-note">{fr?'Paiement FedaPay conservé : son activation sera proposée séparément.':'FedaPay is retained and will be offered separately once enabled.'}</p>
  </section>;
}
