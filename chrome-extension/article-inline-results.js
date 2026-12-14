import {makeBatches} from './ptcg-glossary.js';
// Do not hide the source until all pieces of a long paragraph are translated.
export function inlineResults(blocks,results,warnings={}){
 const ids=new Map();
 for(const item of makeBatches(blocks).flat()){const index=Number(item.id.split(':')[0]);if(!ids.has(index))ids.set(index,[]);ids.get(index).push(item.id);}
 return Array.from(ids,([index,keys])=>({index,keys})).filter(r=>r.keys.every(k=>typeof results[k]==='string'&&results[k].trim())).map(r=>({index:r.index,text:r.keys.map(k=>results[k]).join(''),warning:r.keys.some(k=>warnings[k])}));
}

export function articleProgress(blocks,results){
 const total=blocks.filter(b=>typeof b.text==='string'&&b.text.trim()).length,complete=inlineResults(blocks,results).length;
 return {total,complete,remaining:Math.max(0,total-complete)};
}
// Reuse only exact source pieces within the same article and translation settings.
export function reuseExactPieces(items,cache){
 const results={},warnings={};
 for(const x of items){const v=cache[x.key];if(v?.source===x.text&&typeof v.translation==='string'&&v.translation.trim()){results[x.id]=v.translation;if(v.warning)warnings[x.id]=true;}}
 return {results,warnings};
}

export function mergeMissingPieces(results,warnings,mixed){for(const [id,value] of Object.entries(mixed.results)){if(typeof results[id]==='string'&&results[id].trim())continue;results[id]=value;if(mixed.warnings[id])warnings[id]=true;}return results;}
