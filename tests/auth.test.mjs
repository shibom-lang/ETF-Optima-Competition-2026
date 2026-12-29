import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import handler from '../web/api/auth.js';

const email = 'new@example.test';
const user = { email, id: 'account1', createdAt: new Date().toISOString(), emailVerified: true };
process.env.NEON_AUTH_BASE_URL = 'https://auth.example.test';
process.env.RESEND_API_KEY = 'mock';
process.env.WELCOME_FROM = 'ETF Optima <welcome@example.test>';
for (const key of ['DATABASE_URL','POSTGRES_URL','POSTGRES_PRISMA_URL']) delete process.env[key];

async function exercise(action, body, reply = {}, status = 200, failMail = false) {
    const calls = [];
    const original = global.fetch;
    global.fetch = async (url, options) => {
        calls.push({ url, ...options });
        if (url.startsWith('https://api.resend.com/')) {
            if (failMail) throw Error();
            return Response.json({id:'sent'});
        }
        return Response.json(reply, {status, headers:{'Set-Cookie':'neon-auth=ok; Domain=example.test; Secure; HttpOnly; SameSite=None'}});
    };
    const res = { headers:{}, setHeader(k,v){this.headers[k]=v},status(s){this.code=s;return this},json(v){this.data=v} };
    try {
        await handler({url:'/api/auth?action='+action, method:'POST', headers:{'content-type':'application/json'}, body},res);
        return {calls,res};
    } finally { global.fetch = original; }
}

test('both deployment paths use identical auth code', () => {
    assert.equal(readFileSync('api/auth.js','utf8'),readFileSync('web/api/auth.js','utf8'));
});
test('resend cannot be repurposed as passwordless login',async()=>{
    const {calls}=await exercise('email-otp/send-verification-otp',{email,type:'sign-in',password:'secret'});
    assert.deepEqual(JSON.parse(calls[0].body),{email,type:'email-verification'});
});
test('invalid reset input never reaches Neon',async()=>{
    for (const body of [{email,otp:'123456',password:'tiny'},{email,otp:'',password:'12345678'}]) {
        const {res,calls}=await exercise('email-otp/reset-password',body);
        assert.equal(res.code,400);
        assert.equal(calls.length,0);
    }
});
test('reset and verification keep leading zeros, only reset gets password',async()=>{
    for (const action of ['email-otp/reset-password','email-otp/verify-email']) {
        const body={email,otp:'012345',password:'new password'};
        const {calls}=await exercise(action,body);
        assert.deepEqual(JSON.parse(calls[0].body),action.endsWith('verify-email') ? {email,otp:body.otp}:body);
    }
});
test('reset request masks unknown accounts and preserves throttling',async()=>{
    const request = (code,status)=>exercise('forget-password/email-otp',{email},{code},status);
    assert.equal((await request('USER_NOT_FOUND',404)).res.code,200);
    assert.equal((await request('RATE_LIMIT',429)).res.code,429);
});
test('no welcome for pending, unverified or old accounts',async()=>{
    for (const reply of [{user,token:null},{token:'ok',user:{...user,emailVerified:false}},
        {token:'ok',user:{...user,createdAt:'2020-01-01'}}]) {
        assert.equal((await exercise('sign-up/email',{email},reply)).calls.length,1);
    }
});
test('welcome uses verified Neon address and a stable key across retries',async()=>{
    for (const action of ['email-otp/verify-email','sign-in/email']) {
        const {calls,res}=await exercise(action,{email:'other@example.test',otp:'123456'},{user,token:'ok'});
        assert.equal(calls[1].headers['Idempotency-Key'],'etf-welcome/account1');
        assert.deepEqual(JSON.parse(calls[1].body).to,[email]);
        assert.equal(res.headers['Set-Cookie'][0],'neon-auth=ok; Secure; HttpOnly; SameSite=Lax');
    }
});
test('mail outage does not block login',async()=>{
    const {res}=await exercise('sign-in/email',{email},{user,token:'ok'},200,true);
    assert.equal(res.code,200);
});
