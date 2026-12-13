// Oldify Guard: looks at the page you're on for common scam signs. Nothing leaves your computer.
const OLDIFY_BRANDS = {
  paypal: ['paypal.com'], amazon: ['amazon.com', 'amazon.ca', 'amazon.co.uk', 'amazonaws.com', 'amazon.dev'],
  apple: ['apple.com', 'icloud.com', 'apple.news'], microsoft: ['microsoft.com', 'live.com', 'office.com', 'microsoftonline.com', 'outlook.com', 'bing.com', 'windows.com', 'xbox.com', 'office365.com'],
  google: ['google.com', 'gmail.com', 'youtube.com', 'googleusercontent.com', 'gstatic.com', 'google.co.uk', 'google.ca'],
  netflix: ['netflix.com'], facebook: ['facebook.com', 'fb.com', 'meta.com'], chase: ['chase.com', 'jpmorganchase.com'],
  wellsfargo: ['wellsfargo.com'], bankofamerica: ['bankofamerica.com', 'bofa.com'], citibank: ['citi.com', 'citibank.com'],
  usps: ['usps.com'], fedex: ['fedex.com'], irs: ['irs.gov'], medicare: ['medicare.gov'], socialsecurity: ['ssa.gov'],
  walmart: ['walmart.com'], costco: ['costco.com'], ebay: ['ebay.com'], venmo: ['venmo.com'], zelle: ['zellepay.com'],
  coinbase: ['coinbase.com'], norton: ['norton.com'], mcafee: ['mcafee.com'], geeksquad: ['bestbuy.com'], ezpass: ['e-zpassny.com', 'ezpassnj.com', 'e-zpassiag.com', 'ezpassva.com', 'ezpassmd.com', 'e-zpass.com']
};
const OLDIFY_NICE = { paypal: 'PayPal', ebay: 'eBay', fedex: 'FedEx', mcafee: 'McAfee', bankofamerica: 'Bank of America', wellsfargo: 'Wells Fargo', socialsecurity: 'Social Security', geeksquad: 'Geek Squad', ezpass: 'E-ZPass', usps: 'USPS', irs: 'IRS' };
const OLDIFY_ODD_TLDS = /\.(xyz|top|click|icu|buzz|live|shop|online|site|rest|cfd|sbs|lol|monster|quest|vip|work|support|help)$/;

function oldifySiteOf(host) {
  const p = host.split('.');
  const two = p.slice(-2).join('.');
  return /^(co|com|org|gov|ac|net)\.[a-z]{2}$/.test(two) ? p.slice(-3).join('.') : two;
}
function oldifyCheckPage(doc, loc) {
  const reasons = [];
  let danger = false;
  const host = (loc.hostname || '').toLowerCase();
  if (!host) return { level: 'ok', host, reasons };
  const site = oldifySiteOf(host);
  const plainHost = host.replace(/0/g, 'o').replace(/1/g, 'l').replace(/rn/g, 'm').replace(/-/g, '');
  const name = (b) => OLDIFY_NICE[b] || b.charAt(0).toUpperCase() + b.slice(1);

  for (const [brand, real] of Object.entries(OLDIFY_BRANDS)) {
    if (!plainHost.includes(brand)) continue;
    if (real.some((d) => host === d || host.endsWith('.' + d))) break;
    danger = true;
    reasons.push(`This site uses the name ${name(brand)}, but it is not the real ${name(brand)} website (that is ${real[0]}).`);
    break;
  }
  if (host.includes('xn--')) reasons.push('The web address uses look-alike letters, a trick to copy real sites.');
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) reasons.push('The address is only numbers. Real companies use a name.');

  const text = ((doc.body && doc.body.innerText) || '').slice(0, 20000).toLowerCase();
  const pw = !!doc.querySelector('input[type=password]');
  const pay = !!doc.querySelector('input[autocomplete^="cc-"], input[name*="card" i], input[name*="cvv" i], input[name*="ssn" i]');
  if ((pw || pay) && loc.protocol === 'http:') { danger = true; reasons.push('It asks for a password or card number but the page is not secure.'); }
  if (OLDIFY_ODD_TLDS.test(host) && (pw || pay)) reasons.push('It asks for private details on an unusual kind of web address.');

  const phone = /(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/.test(text);
  if (phone && /(virus|infected|hacked|spyware|trojan|locked|blocked|suspended|unauthorized|security alert|warning)/.test(text) && /(call|contact|phone|toll.free|support)/.test(text) && /(microsoft|windows|apple|support|technician|helpline|firewall|defender)/.test(text)) {
    danger = true; reasons.push('It says your computer has a problem and gives a number to call. Real companies never do this. Do not call.');
  }
  if (/(gift ?card|itunes card|google play card|steam card)/.test(text) && /(pay|payment|purchase|redeem code|send the code|card number)/.test(text) && /(fine|owe|penalty|fee|warrant|account|tax)/.test(text)) {
    danger = true; reasons.push('It asks to be paid with gift cards. Only scammers ask for that.');
  }
  if (/(bitcoin|crypto) atm/.test(text)) { danger = true; reasons.push('It tells you to use a Bitcoin ATM. That is always a scam.'); }
  if (/(you (have )?won|congratulations.{0,40}(winner|selected)|claim your (prize|reward))/.test(text) && (pw || pay || /shipping fee|small fee/.test(text))) reasons.push('It says you won a prize but wants details or a fee.');
  if (/(unpaid toll|package.{0,30}(on hold|could not be delivered)|redelivery fee|update your (delivery|address) details)/.test(text) && (pay || pw || /pay/.test(text))) { danger = true; reasons.push('An unpaid toll or package fee page. These are very common scams.'); }

  const level = danger ? 'danger' : reasons.length ? 'careful' : 'ok';
  return { level, host, site, reasons, password: pw };
}
