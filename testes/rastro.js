'use strict';
var path=require('path'), src=path.join(__dirname,'..','src');
var R=require(src+'/regras.js'); require(src+'/arena.js'); require(src+'/ia.js');
var M=require(src+'/motor.js'), I=require(src+'/nexo-importador.js'), RIV=require(src+'/rivais.js').RIVAIS;
var a=+process.argv[2]||0,b=+process.argv[3]||1, sem=+process.argv[4]||7;
var v=p=>I.validarParceiro(JSON.parse(JSON.stringify(p)),R.CATALOGO).parceiro;
var luta=M.criarLuta({parceiros:[v(RIV[a]),v(RIV[b])],arena:'distrito_prisma',semente:sem,contagem:false});
var ult='';
for(var i=0;i<81*60&&!luta.fim;i++){M.passo(luta);
 if(i%30===0){var s=luta.lutadores.map(l=>l.nome.slice(0,4)+' '+l.estado.slice(0,5)+(l.acao?':'+(l.acao.hab?l.acao.hab.id.slice(0,6):l.acao.tipo):'')+(l.escudo?'+esc':'')+' v'+Math.round(l.vida)+' e'+Math.round(l.energia)+' ('+l.x.toFixed(1)+','+l.y.toFixed(1)+')').join(' | ');
 console.log(luta.t.toFixed(1).padStart(5),s);}}
console.log(luta.fim, luta.lutadores.map(l=>JSON.stringify(l.est2)).join('\n'));
