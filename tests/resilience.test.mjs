import test from 'node:test';
import assert from 'node:assert/strict';
import {stress,preset,funds} from '../web/src/resilience.js';
import {UNIVERSE} from '../web/api/_hybridEngine.js';
const basket={amount:100000,cashRemainder:5000,rows:[{name:'PharmaBees',value:45000},{name:'GoldBees',value:10000},{name:'ITBees',value:40000}]};
test('shock universe matches the pricing engine',()=>{
    assert.deepEqual(funds,UNIVERSE.map(a=>a.short));
});
test('opposite leadership shocks hit each holding once and retain cash',()=>{
    const down=stress(basket,preset(2));
    assert.equal(down.end,88500);
    assert.equal(down.change,-11500);
    assert.equal(down.recovery,11500/88500);
    assert.equal(down.breach,10000/45000);
    assert.equal(stress(basket,preset(3)).change,6000);
    assert.equal(stress(basket,preset(5)).change,0);
});
test('all cash, complete loss, and invalid shocks',()=>{
    const scenario=preset(5);
    scenario.shocks.PharmaBees=-100;
    assert.equal(stress({amount:100,cashRemainder:0,rows:[{name:'PharmaBees',value:100}]},scenario).recovery,null);
    assert.equal(stress({amount:100,cashRemainder:100,rows:[]},scenario).breach,null);
    scenario.shocks.PharmaBees=-101;
    assert.throws(()=>stress(basket,scenario));
    assert.throws(()=>stress({...basket,cashRemainder:0},preset(2)));
});
