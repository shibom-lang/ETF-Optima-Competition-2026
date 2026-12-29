import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(file,'utf8');
const url = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
const sql = url('export const query = (...args) => globalThis.activityQuery(...args)');
const stats = url(read('web/api/_activity.js').replace('./db.js',sql));
const auth = url('export const getAuthenticatedSession = req => req.session');
const {default:handler} = await import(url(read('web/api/activity.js').replace('./_activity.js', stats).replace('./_auth.js', auth)));
const owner = {id:'owner',email:'owner@example.test',emailVerified:true};
async function request(user,body) {
    const res = {headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},end(){},json(v){this.data=v}};
    await handler({method:body?'POST':'GET',headers:{'content-type':'application/json'},session:{user},body},res);
    return res;
}
test('same implementation for both deployment roots',()=>{
    for (const file of ['activity.js','_activity.js','auth.js']) assert.equal(read('api/'+file), read('web/api/'+file));
});
test('anonymous, unconfigured, unverified and non-owner accounts cannot read metrics',async()=>{
    delete process.env.ETF_ADMIN_EMAIL;
    const guest=await request(null);
    assert.equal(guest.code,401);
    assert.match(guest.headers['Cache-Control'],/no-store/);
    assert.equal((await request(owner)).code,403);
    process.env.ETF_ADMIN_EMAIL=owner.email;
    assert.equal((await request({...owner,emailVerified:false})).code,403);
    assert.equal((await request({...owner,email:'else@example.test'})).code,403);
});
test('browser cannot submit login events or raw identifiers',async()=>{
    assert.equal((await request(null,{page:'login',visit:'a'.repeat(32)})).code,400);
    assert.equal((await request(null,{page:'home',visit:'email@example.test'})).code,400);
});
test('counts visits, users and logins separately without exposing identities',{skip:!process.env.PGLITE_MODULE},async t=>{
    const { PGlite } = await import(process.env.PGLITE_MODULE);
    const db=new PGlite();
    t.after(()=>db.close());
    await db.exec('CREATE TABLE profiles(id text); CREATE TABLE portfolios(id text); INSERT INTO portfolios VALUES (1),(2);');
    globalThis.activityQuery=async (q,args=[])=>{
        if(q.includes('neon_auth') && !q.includes('CREATE')) {
            const check=await db.query("SELECT to_regclass('neon_auth.user') AS users");
            if(!check.rows[0].users) return {connected:false,rows:[]};
        }
        return {connected:true,rows:(await db.query(q,args)).rows};
    };
    process.env.ETF_ADMIN_EMAIL=owner.email;
    const visit='a'.repeat(32);
    for(const page of ['home','home','compare']) assert.equal((await request(owner,{page,visit})).code,204);
    await request(null,{page:'dashboard',visit:'b'.repeat(32),userId:'fake'});
    const {record} = await import(stats);
    await record('login',owner.id,owner.id);
    const {data,code}=await request(owner);
    assert.equal(code,200);
    assert.equal(data.registered,null);
    assert.equal(data.portfolios,2);
    assert.equal(data.active,1);
    assert.equal(data.days.length,30);
    assert.deepEqual(data.days[0],{day:data.first_day,home:2,dashboard:1,compare:1,visits:2,active:1,logins:1});
    assert.doesNotMatch(JSON.stringify(data),/owner|example|aaaaaaa/);
    await db.exec('CREATE SCHEMA neon_auth; CREATE TABLE neon_auth."user"(id text); INSERT INTO neon_auth."user" VALUES (1),(2),(3);');
    assert.equal((await request(owner)).data.registered,3);
});
