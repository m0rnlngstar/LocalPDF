/* Modèles de mini-apps HTML autonomes, pensées pour tenir dans un seul QR. */
(function (global) {
  'use strict';

  const BASE_CSS = `
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box}
body{margin:0;font:16px system-ui,sans-serif;background:#f4f5fa;color:#0f172a;padding:16px}
.c{max-width:420px;margin:auto;background:#fff;border-radius:18px;padding:20px;box-shadow:0 8px 28px #0f172a14}
h1{font-size:20px;margin:0 0 14px}
label{display:block;font-size:13px;font-weight:600;margin:10px 0 4px}
input,select{width:100%;padding:10px 12px;border:1.5px solid #e2e8f0;border-radius:10px;font:inherit}
input:focus,select:focus{outline:none;border-color:#4f46e5}
.row{display:flex;gap:10px}.row>div{flex:1}
.r{margin-top:16px;padding:14px;border-radius:14px;background:#eef2ff}
.big{font-size:30px;font-weight:800;color:#4f46e5}
.s{display:flex;justify-content:space-between;font-size:14px;padding:3px 0}
.chk{display:flex;align-items:center;gap:8px;font-weight:400}.chk input{width:auto}
</style>`;

  const TEMPLATES = {
    carburant: {
      label: 'Simulateur carburant',
      name: 'simulateur-carburant',
      code: `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Simulateur carburant</title>${BASE_CSS}</head>
<body><div class="c">
<h1>⛽ Coût d'un trajet</h1>
<label>Distance (km)</label><input id="d" type="number" value="120" min="0">
<label class="chk"><input id="ar" type="checkbox" checked> Aller-retour</label>
<div class="row">
<div><label>Conso (L/100 km)</label><input id="c" type="number" value="6.5" step="0.1"></div>
<div><label>Prix (€/L)</label><input id="p" type="number" value="1.85" step="0.01"></div>
</div>
<label>Carburant</label>
<select id="f"><option value="2.31">Essence</option><option value="2.68">Gazole</option><option value="1.66">GPL</option><option value="0">Électrique</option></select>
<label>Passagers (partage)</label><input id="n" type="number" value="1" min="1">
<div class="r">
<div class="big" id="t">–</div>
<div class="s"><span>Par personne</span><b id="pp"></b></div>
<div class="s"><span>Carburant</span><b id="l"></b></div>
<div class="s"><span>Coût au km</span><b id="k"></b></div>
<div class="s"><span>CO₂ estimé</span><b id="co"></b></div>
</div></div>
<script>
var $=function(i){return document.getElementById(i)};
var eur=function(v){return v.toLocaleString('fr-FR',{style:'currency',currency:'EUR'})};
function calc(){
  var km=(+$('d').value||0)*($('ar').checked?2:1);
  var L=km*(+$('c').value||0)/100, cost=L*(+$('p').value||0), n=Math.max(1,+$('n').value||1);
  $('t').textContent=eur(cost);
  $('pp').textContent=eur(cost/n);
  $('l').textContent=L.toFixed(1).replace('.',',')+' L pour '+km+' km';
  $('k').textContent=km?eur(cost/km):'–';
  $('co').textContent=Math.round(L*(+$('f').value))+' kg';
}
document.querySelectorAll('input,select').forEach(function(e){e.addEventListener('input',calc)});
calc();
</script></body></html>`,
    },
    tva: {
      label: 'Calculatrice TVA',
      name: 'calculatrice-tva',
      code: `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Calculatrice TVA</title>${BASE_CSS}</head>
<body><div class="c">
<h1>🧾 HT ⇄ TTC</h1>
<label>Montant (€)</label><input id="m" type="number" value="1000" step="0.01">
<div class="row">
<div><label>Le montant est</label><select id="s"><option value="ht">HT</option><option value="ttc">TTC</option></select></div>
<div><label>Taux</label><select id="t"><option>20</option><option>10</option><option>5.5</option><option>2.1</option><option>0</option></select></div>
</div>
<div class="r">
<div class="s"><span>Montant HT</span><b id="ht"></b></div>
<div class="s"><span>TVA</span><b id="tv"></b></div>
<div class="big" id="ttc"></div>
</div>
<p style="font-size:12px;color:#64748b">Taux français : 20 % normal, 10 % intermédiaire, 5,5 % réduit, 2,1 % particulier.</p>
</div>
<script>
var $=function(i){return document.getElementById(i)};
var eur=function(v){return v.toLocaleString('fr-FR',{style:'currency',currency:'EUR'})};
function calc(){
  var m=+$('m').value||0, r=(+$('t').value)/100;
  var ht=$('s').value==='ht'?m:m/(1+r);
  ht=Math.round(ht*100)/100;
  var tva=Math.round(ht*r*100)/100;
  $('ht').textContent=eur(ht);$('tv').textContent=eur(tva);$('ttc').textContent=eur(ht+tva)+' TTC';
}
document.querySelectorAll('input,select').forEach(function(e){e.addEventListener('input',calc)});
calc();
</script></body></html>`,
    },
    addition: {
      label: 'Partage d\'addition',
      name: 'partage-addition',
      code: `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Partage d'addition</title>${BASE_CSS}</head>
<body><div class="c">
<h1>🍽️ Partager l'addition</h1>
<label>Total de l'addition (€)</label><input id="a" type="number" value="86.40" step="0.01">
<div class="row">
<div><label>Personnes</label><input id="n" type="number" value="4" min="1"></div>
<div><label>Pourboire</label><select id="p"><option value="0">0 %</option><option value="5">5 %</option><option value="10" selected>10 %</option><option value="15">15 %</option></select></div>
</div>
<label class="chk"><input id="r" type="checkbox" checked> Arrondir à l'euro supérieur</label>
<div class="r">
<div class="big" id="pp"></div>
<div class="s"><span>Pourboire</span><b id="tip"></b></div>
<div class="s"><span>Total</span><b id="tot"></b></div>
</div></div>
<script>
var $=function(i){return document.getElementById(i)};
var eur=function(v){return v.toLocaleString('fr-FR',{style:'currency',currency:'EUR'})};
function calc(){
  var a=+$('a').value||0, n=Math.max(1,+$('n').value||1), tip=a*(+$('p').value)/100;
  var pp=(a+tip)/n; if($('r').checked) pp=Math.ceil(pp);
  $('pp').textContent=eur(pp)+' / pers.';$('tip').textContent=eur(tip);$('tot').textContent=eur(pp*n);
}
document.querySelectorAll('input,select').forEach(function(e){e.addEventListener('input',calc)});
calc();
</script></body></html>`,
    },
    vierge: {
      label: 'Page vierge',
      name: 'ma-mini-app',
      code: `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Ma mini-app</title>${BASE_CSS}</head>
<body><div class="c">
<h1>Ma mini-app</h1>
<p>Remplacez ce contenu par votre HTML, CSS et JavaScript.</p>
<button onclick="this.textContent='Ça marche hors-ligne ✓'">Tester</button>
</div></body></html>`,
    },
  };

  global.Templates = TEMPLATES;
})(window);
