import React, { useState } from 'react';

const PHONE = '22897159944';
export default function SubscriptionPanel({ lang='fr' }) {
  const [plan,setPlan]=useState('premium_monthly');
  const fr=lang==='fr';
  const message=fr
    ? `Bonjour DADA WORLD, je souhaite m'abonner à l'offre ${plan==='premium_monthly'?'Premium mensuelle':'Premium annuelle'}. Merci de m'indiquer le tarif et les modalités de paiement WhatsApp.`
    : `Hello DADA WORLD, I would like to subscribe to the ${plan==='premium_monthly'?'monthly Premium':'yearly Premium'} plan. Please send me the price and WhatsApp payment instructions.`;
  const url='https://wa.me/'+PHONE+'?text='+encodeURIComponent(message);
  return <section className="subscription-panel">
    <div><p className="eyebrow">DADA WORLD</p><h2>{fr?'Choisir un abonnement':'Choose a subscription'}</h2>
      <p>{fr?'Demandez votre abonnement directement à notre équipe sur WhatsApp. Votre accès Premium sera activé après vérification du paiement.':'Request your subscription directly from our team on WhatsApp. Premium access is activated after payment verification.'}</p>
    </div>
    <label className="subscription-select">{fr?'Formule souhaitée':'Preferred plan'}
      <select value={plan} onChange={e=>setPlan(e.target.value)}>
        <option value="premium_monthly">{fr?'Premium mensuel':'Monthly Premium'}</option>
        <option value="premium_yearly">{fr?'Premium annuel':'Yearly Premium'}</option>
      </select>
    </label>
    <a className="subscription-whatsapp" href={url} target="_blank" rel="noopener noreferrer">{fr?'Demander via WhatsApp':'Request via WhatsApp'} ↗</a>
    <p className="subscription-note">{fr?'Paiement FedaPay conservé : son activation sera proposée séparément.':'FedaPay is retained and will be offered separately once enabled.'}</p>
  </section>;
}
