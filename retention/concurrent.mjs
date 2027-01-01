import assert from 'node:assert/strict'
import {setImmediate as tick} from 'node:timers/promises'
import {getEventListeners} from 'node:events'
import {streamAgentRun,pollAgentRun} from './src/tools/agentRun.ts'
const fixed=process.argv.includes('fixed')
for(const mode of ['stream','poll']){
 const workers=8,n=mode==='stream'?2000:100
 let ready=0,release,arrived,cancels=0
 const barrier=new Promise(r=>release=r),all=new Promise(r=>arrived=r)
 const refs=[],signals=[]
 async function pause(){if(++ready===workers)arrived();await barrier}
 function keep(x){refs.push(new WeakRef(x));return x}
 async function task(i){
  const id='agent_run_'+i,control=new AbortController()
  signals.push(control)
  let count=0
  async function* events(){
   yield {event:'agent_run.created',data:{id}}
   for(let j=0;j<n;j++)yield {event:'agent_run.search_trace',data:keep({callId:'one',text:'search '+j})}
   await pause()
   if(i%2)await new Promise(()=>{})
   yield {event:'agent_run.completed',data:{id,status:'completed'}}
  }
  const client={createStream:async()=>events(),getRun:async()=>{
   if(count++<n)return keep({id,status:'running'})
   await pause()
   if(i%2)throw Error('late failure')
   return {id,status:'completed'}
  },cancelRun:()=>{cancels++}}
  const args={signal:control.signal,client,runId:id,runInput:{query:'test'},pollIntervalMs:0}
  const outcome=await (mode==='stream'?streamAgentRun:pollAgentRun)(args)
  assert.equal(outcome.status,i%2?'running':'completed');assert.equal(outcome.runId,id)
 }
 const pending=Promise.all(Array.from({length:workers},(_,i)=>task(i)))
 await all;await tick();global.gc();global.gc()
 const live=refs.filter(r=>r.deref()).length
 for(const [i,c] of signals.entries())if(i%2)c.abort()
 release();await pending;await tick()
 for(const c of signals)assert.equal(getEventListeners(c.signal,'abort').length,0)
 assert.equal(cancels,0)
 console.log(JSON.stringify({node:process.version,fixed,mode,workers,samples:refs.length,live,cancels}))
 if(fixed)assert.ok(live<=workers*2)
}
