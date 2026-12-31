import test from 'node:test'
import assert from 'node:assert/strict'
import {Deck,panel,listing,time,clean} from './deck.js'
const songs=Array.from({length:20},(_,i)=>({name:'Song '+i,len:200,by:'DJ'}))
const [a,b,c]=songs
function init(){const d=new Deck();d.add([a,b,c]);d.next();return d}
test('FIFO, finish',()=>{const d=init();assert.equal(d.next(),b);assert.equal(d.next(),c);assert.equal(d.next(),null)})
test('track repeat and manual skip',()=>{const d=init();d.loop='Track';assert.equal(d.next('end'),a);assert.equal(d.next(),b)})
test('queue cycles',()=>{const d=init();d.loop='Queue';d.next('end');assert.deepEqual(d.q,[c,a])})
test('broken audio cannot repeat',()=>{const d=init();d.loop='Queue';d.next('error');assert.deepEqual(d.q,[c]);assert.equal(d.history.length,0)})
test('previous and replay order',()=>{const d=init();d.next();assert.equal(d.back(),a);assert.equal(d.next(),b)})
test('move and remove',()=>{const d=init();d.move(2,1);d.move(2);assert.deepEqual(d.q,[c]);assert.throws(()=>d.move(3))})
test('capacity and play next',()=>{const d=init();d.add([a],true);assert.equal(d.next(),a);assert.throws(()=>d.add(Array(100).fill(a)))})
test('shuffle preserves tracks',()=>{const d=init();d.shuffle();assert.deepEqual(new Set(d.q),new Set([b,c]));assert.equal(d.now,a)})
test('panel controls and pause',()=>{const d=init();d.paused=true;const p=panel(d,100);assert.equal(new Set(p.components.flatMap(r=>r.components.map(x=>x.custom_id))).size,7);assert.match(p.embeds[0].author.name,/PAUSED/);assert.match(p.embeds[0].description,/1:40/)})
test('safe titles and pages',()=>{assert.equal(time(61),'1:01');assert.ok(!clean('@everyone').includes('@'));assert.match(listing(songs,2),/Song 10/);assert.doesNotMatch(listing(songs,2),/Song 9/)})
