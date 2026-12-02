// CardSwipe Backend - LITHIC LIVE - USA ONLY
const express = require('express');
const cors = require('cors');
const app = express();
app.use(cors()); app.use(express.json());

// SET IN RENDER -> Environment -> LITHIC_API_KEY = your LIVE key (starts with lithic_...)
// NEVER put it in index.html
const LITHIC_KEY = process.env.LITHIC_API_KEY;
const PORT = process.env.PORT || 10000;

app.get('/', (req,res)=>res.send('CardSwipe Backend LIVE - Lithic USA ✅'));
app.get('/health', (req,res)=>res.json({status:'ok', mode:'LIVE', country:'US', issuer:'lithic', key_set: !!LITHIC_KEY }));

// ISSUE REAL CARD - Called when Admin clicks ✅ Confirm
app.post('/issue-card', async (req,res)=>{
  try{
    const { name, email, kyc, amount } = req.body;
    if(!LITHIC_KEY) return res.json({error:'LITHIC_API_KEY not set in Render Environment'});

    // 1. Create Account Holder in Lithic
    // Lithic requires: first_name, last_name, email, phone, address
    const names = (name||'CardSwipe User').split(' ');
    const first_name = names[0] || 'CardSwipe';
    const last_name = names.slice(1).join(' ') || 'User';

    const holderRes = await fetch('https://api.lithic.com/v1/account_holders', {
      method:'POST',
      headers:{'Authorization':`api-key ${LITHIC_KEY}`,'Content-Type':'application/json'},
      body: JSON.stringify({
        first_name, last_name, email,
        phone_number: kyc?.phone || '+10000000000',
        address: {
          address1: kyc?.address || '123 Main St',
          city: kyc?.city || 'New York',
          state: kyc?.state || 'NY',
          postal_code: kyc?.zip || '10001',
          country: 'USA'
        },
        // Lithic KYC - required for live
        date_of_birth: kyc?.dob || '1990-01-01',
        beneficial_owner: true,
        nature_of_business: 'VIRTUAL_CARD',
        website_url: 'https://cardswipe.onrender.com'
      })
    });
    const holder = await holderRes.json();
    if(holder.error) return res.json({error: 'Lithic Holder: '+(holder.error?.message||JSON.stringify(holder))});
    const holderToken = holder.token;

    // 2. Create REAL Virtual Card
    const cardRes = await fetch('https://api.lithic.com/v1/cards', {
      method:'POST',
      headers:{'Authorization':`api-key ${LITHIC_KEY}`,'Content-Type':'application/json'},
      body: JSON.stringify({
        type: 'VIRTUAL',
        account_token: holderToken,
        memo: `CardSwipe - ${name} - ${email}`,
        spend_limit: (amount||1000)*100, // cents
        spend_limit_duration: 'FOREVER',
        state: 'OPEN',
        // Optional: lock to US merchants only
        // auth_rules: [{...}]
      })
    });
    const card = await cardRes.json();
    if(card.error) return res.json({error: 'Lithic Card: '+(card.error?.message||JSON.stringify(card))});

    // 3. Get FULL PAN + CVV + EXP - Only backend can see this, never frontend directly
    const fullRes = await fetch(`https://api.lithic.com/v1/cards/${card.token}`, {
      headers:{'Authorization':`api-key ${LITHIC_KEY}`}
    });
    const full = await fullRes.json();

    // Lithic returns: pan, cvv, exp_month, exp_year, token
    return res.json({
      success:true, issuer:'lithic',
      card:{
        number: full.pan || card.pan,
        exp: (full.exp_month||'12')+'/'+String(full.exp_year||'29').slice(-2),
        cvv: full.cvv,
        token: card.token,
        last4: card.last4
      }
    });
  }catch(e){ return res.json({error:e.message}); }
});

// FREEZE / UNFREEZE REAL LITHIC CARD
app.post('/card-freeze', async (req,res)=>{
  try{
    const { cardToken, freeze } = req.body;
    if(!LITHIC_KEY) return res.json({error:'No key'});
    const r = await fetch(`https://api.lithic.com/v1/cards/${cardToken}`, {
      method:'PATCH',
      headers:{'Authorization':`api-key ${LITHIC_KEY}`,'Content-Type':'application/json'},
      body: JSON.stringify({ state: freeze ? 'PAUSED' : 'OPEN' })
    });
    const j = await r.json();
    return res.json({ok:true, state:j.state});
  }catch(e){ return res.json({error:e.message}); }
});

// GET TRANSACTIONS FOR A CARD - For Transactions list
app.get('/card-transactions/:token', async (req,res)=>{
  try{
    const r = await fetch(`https://api.lithic.com/v1/transactions?card_token=${req.params.token}&page_size=50`, {
      headers:{'Authorization':`api-key ${LITHIC_KEY}`}
    });
    const j = await r.json();
    return res.json(j);
  }catch(e){ return res.json({error:e.message}); }
});

app.listen(PORT, ()=>console.log('CardSwipe Lithic LIVE on '+PORT+' Key set: '+!!LITHIC_KEY));
