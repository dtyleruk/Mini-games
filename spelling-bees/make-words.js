// Builds words.js. Only needed to change the word list; the game itself has no build step.
// Run with: node make-words.js <enable1.txt> <folder of the wordlist-english npm package>
//
// The list is every word of 3 to 15 letters in ENABLE (public domain, American) or in SCOWL's English and British lists
// up to size 70 (see words-licence.txt), so COLOUR and COLOR both count. A digit after a word marks how common it is:
// 1 everyday, 2 well known, none for the rest. The computer players only use marked words.
const fs=require('fs'),path=require('path'),[,,enable,scowl]=process.argv;
const ok=w=>/^[a-z]{3,15}$/.test(w);
const sizes=ns=>ns.flatMap(n=>['english','british'].flatMap(k=>JSON.parse(fs.readFileSync(path.join(scowl,`${k}-words-${n}.json`)))).filter(ok));
const words=new Map(fs.readFileSync(enable,'utf8').split(/\s+/).filter(ok).map(w=>[w,'']));
for(const w of sizes([40,50,55,60,70]))if(!words.has(w))words.set(w,'');
// Real words you may play, but the computer won't.
const rude=/fuck|shit|cunt|nigg|fagg?ot|^fags?$|wank|bitch|slut|whore|rape|rapist|piss|^cock(s|ed)?$|^dicks?$|^tits?$|twat|^arse|^ass(es)?$|asshole|bastard|^cum|^jews?$|^jap|^spic|^coons?$|^dykes?$|^kikes?$|^wogs?$|^pak|^crap|retard|porn|penis|vagina|^anus|^anal$|^semen|sperm|erotic|^sex|orgasm|^nazi|^negro|queer|spastic|cripple|^homos?$|lesbian|masturb|incest|molest|suicid|genocid|holocaust|^cocaine|^heroin$|bugger|bollock|^prick|^boobs?$|^gyp|^turd|^fart|^hooker|prostitut|^slag|^sod(s|ding)?$|castrat|^lynch|^chink|^gooks?$|^paed|^pedo/;
for(const [tier,ns] of [['2',[35]],['1',[10,20]]])for(const w of sizes(ns))if(!words.has(w)||!rude.test(w))words.set(w,tier);
// SCOWL counts some abbreviations as words
for(const w of ['etc','inc','ltd','viz','vii','iii','viii','xii','xiii','xiv','xvi','xvii','xviii','xix','xxi','xxii','xxiii','http','www','html','url','ascii','asap','dept','govt','pct'])words.delete(w);
const list=[...words].sort((a,b)=>a[0]<b[0]?-1:1).map(([w,t])=>w+t);
const note=`// The word list for Spelling Bees, made by make-words.js. 1 and 2 after a word mark common ones.
// Sources: ENABLE (public domain) and SCOWL, Copyright 2000-2016 by Kevin Atkinson, used under the terms in words-licence.txt.
`;
fs.writeFileSync(path.join(__dirname,'words.js'),note+'var SB_WORDS=`'+list.join('\n')+'`;\n');
console.log(list.length,'words,',list.filter(w=>w.endsWith('1')).length,'everyday,',list.filter(w=>w.endsWith('2')).length,'well known');
