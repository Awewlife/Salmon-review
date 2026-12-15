import test from 'node:test';
import assert from 'node:assert/strict';
import SplatNet3Api from 'nxapi/splatnet3';
import '../server/nxapi-coop.js';
import {classify} from '../server/errors.js';
import {cliError} from '../server/nxapi-cli.js';

function clientWithFailure(error){
  const api=Object.create(SplatNet3Api.prototype);
  api.calls=0;
  api.persistedQuery=async()=>{api.calls++;throw error};
  return api;
}

test('a dump allows one extra attempt per read and two extra attempts across all reads',async()=>{
  const error=Object.assign(new Error('read'),{cause:{code:'EAI_AGAIN'}});
  const api=clientWithFailure(error);
  await assert.rejects(api.getCoopHistory(),e=>e===error);
  assert.equal(api.calls,2);
  await assert.rejects(api.getCoopHistoryDetail('second'),e=>e===error);
  assert.equal(api.calls,4);
  await assert.rejects(api.getCoopHistoryDetail('third'),e=>e===error);
  assert.equal(api.calls,5);
});

test('auth, protocol and rate errors never trigger another immediate request',async()=>{
  for(const error of [
    new Error('invalid_grant'),new Error('Remote configuration prevents SplatNet 3 authentication'),
    new Error('Invalid web service'),new Error('invalid_record'),
    ...[401,403,429,503].map(status=>Object.assign(new Error('request rejected'),{response:{status,headers:new Headers(status===503?{'Retry-After':'60'}:{})}}))
  ]){
    const api=clientWithFailure(error);
    await assert.rejects(api.getCoopHistory(),e=>e===error);assert.equal(api.calls,1);
  }
  const expired=clientWithFailure(new Error('fetch failed'));expired._token_expired=true;
  await assert.rejects(expired.getCoopHistory(),/fetch failed/);assert.equal(expired.calls,1);
});

test('temporary DNS, transport and upstream failures keep the network recovery policy',()=>{
  for(const code of ['ECONNRESET','ETIMEDOUT','EAI_AGAIN','UND_ERR_SOCKET','ENETUNREACH','EHOSTUNREACH']){
    assert.equal(classify({code}),'network');assert.equal(classify({cause:{code}}),'network');
  }
  for(const status of [408,502,503,504])assert.equal(classify({response:{status}}),'network');
  assert.equal(cliError('Fetching co-op history 20261214T174015\nSALMON_NETWORK\n').message,'network');
  assert.equal(cliError('fetch failed').renewalFailed,undefined);
  for(const [text,code] of [['401','auth_required'],['429','rate_limited'],['Remote configuration prevents','upstream_disabled']]){
    const error=cliError('SALMON_RENEWAL_NETWORK\n'+text);
    assert.equal(error.message,code);assert.equal(error.renewalFailed,undefined);
  }
});
