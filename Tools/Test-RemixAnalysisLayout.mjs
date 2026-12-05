import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),layout=require('../js/remix-analysis-layout.js');
class Element {
  constructor(doc,tag){this.ownerDocument=doc;this.tagName=tag;this.children=[];this.parentElement=null;this.attributes={};this.listeners={};this.hidden=false;this.tabIndex=0;}
  get firstElementChild(){return this.children[0]||null;}
  append(...nodes){for(const node of nodes){if(node.parentElement)node.parentElement.children=node.parentElement.children.filter(n=>n!==node);node.parentElement=this;this.children.push(node);}}
  replaceChildren(...nodes){for(const c of this.children)c.parentElement=null;this.children=[];this.append(...nodes);}
  setAttribute(name,value){this.attributes[name]=value;}
  addEventListener(name,fn){this.listeners[name]=fn;}
  fire(name,props={}){this.listeners[name]?.(props);}
  getBoundingClientRect(){return {top:100};}
  scrollIntoView(){this.scrolled=true;}
  focus(){this.focused=true;}
}
const doc={createElement(tag){return new Element(this,tag);}},container=doc.createElement('section'),heading=doc.createElement('h2'),operational=doc.createElement('article'),cohort=doc.createElement('article'),experiment=doc.createElement('article');container.append(heading,operational,cohort,experiment);const changes=[];
const view=layout.create(container,{operational:[operational],cohort:[cohort],experimental:[experiment]},'cohort',(id,interaction)=>changes.push([id,interaction]));assert.equal(container.firstElementChild,heading);assert.equal(view.active,'cohort');assert.equal(view.groups.cohort.hidden,false);assert.equal(view.groups.operational.hidden,true);assert.equal(cohort.parentElement,view.groups.cohort);assert.equal(operational.parentElement,view.groups.operational);assert.equal(experiment.parentElement,view.groups.experimental);const tabs=container.children[2].children;assert.equal(tabs[1].attributes['aria-selected'],'true');assert.equal(tabs[0].tabIndex,-1);tabs[2].fire('click');assert.equal(view.active,'experimental');assert.equal(view.groups.cohort.hidden,true);assert.equal(view.groups.experimental.hidden,false);assert.equal(experiment.parentElement,view.groups.experimental);let prevented=false;tabs[2].fire('keydown',{key:'ArrowRight',preventDefault(){prevented=true;}});assert(prevented);assert.equal(view.active,'operational');assert(tabs[0].focused);assert.deepEqual(changes,[['cohort',false],['experimental',true],['operational',true]]);
assert.equal(layout.normalize(null),'operational');assert.equal(layout.normalize('other'),'operational');const base='https://example.test/remixes.html?song=new-song&mode=analysis';assert.equal(layout.applyRoute(base,'analysis','cohort').searchParams.get('analysis'),'cohort');assert.equal(layout.applyRoute(base+'&analysis=cohort','journal','cohort').searchParams.has('analysis'),false);assert.equal(layout.applyRoute(base,'analysis','invalid').searchParams.get('analysis'),'operational');console.log('Analysis layout: view routing, preservation of panels, accessibility and keyboard navigation passed.');
