import {createServer} from 'node:http'
import {once} from 'node:events'
import {setImmediate as tick} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js'
import {registerAgentRunTool} from './src/tools/agentRun.ts'
const n=Number(process.argv[2]),size=Number(process.argv[3]),id='agent_run_1'
let posts=0, response, start, held, elapsed
const heap=()=>{global.gc();global.gc();return process.memoryUsage().heapUsed}
const send=(event,data)=>response.write('event: agent_run.'+event+'\ndata: '+JSON.stringify(data)+'\n\n')
const server=createServer((req,res)=>{
 assert.equal(req.method,'POST');assert.equal(req.url,'/agent/runs');posts++;req.resume()
 response=res;res.writeHead(200,{'content-type':'text/event-stream'})
 send('created',{id,status:'queued'});send('started',{id,status:'running'})
})
server.listen(0,'127.0.0.1');await once(server,'listening')
process.env.EXA_API_BASE_URL='http://127.0.0.1:'+server.address().port
const mcp=new McpServer({name:'fixture',version:'1'}), client=new Client({name:'probe',version:'1'})
registerAgentRunTool(mcp,{exaApiKey:'fixture'})
const [a,b]=InMemoryTransport.createLinkedPair();await mcp.connect(a);await client.connect(b)
let then
async function progress({message}){
 if(message?.endsWith(' started')){
  await tick();start=heap();then=performance.now()
  for(let i=0;i<n;i++){
   if(!send('search_trace',{text:i+' '+ 'x'.repeat(size),tool:'search',callId:'same'}))await once(response,'drain')
  }
  send('preliminary_list',{preliminaryList:{round:1,answer:'marker'}})
 }
 if(message?.startsWith('preliminary list (round 1)')){
  elapsed=performance.now()-then;await tick();held=heap()-start
  send('completed',{id,status:'completed',output:{text:'done',grounding:[],structured:null},usage:{searches:1},costDollars:{total:0.012}})
  response.end()
 }
}
try{
 const r=await client.callTool({name:'agent_run',arguments:{query:'test'}},undefined,{onprogress:progress})
 assert.equal(r.structuredContent?.status,'completed');assert.equal(r.structuredContent?.id,id)
 assert.equal(r.structuredContent.output.text,'done');assert.equal(posts,1);assert.ok(Number.isFinite(held))
 await tick();console.log(JSON.stringify({node:process.version,n,size,held,after:heap()-start,elapsed,posts}))
}finally{await client.close();await mcp.close();server.close();server.closeAllConnections()}
