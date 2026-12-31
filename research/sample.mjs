import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { reportData } from '../web/src/basket.js';
import { portfolioPDF } from '../web/src/report.js';

import { UNIVERSE, evaluateAssetEligibility, computeHybridModel } from '../web/api/_hybridEngine.js';
const file = new URL('../research/data/research_prices.csv.gz',import.meta.url);
const [header,...rows] = gunzipSync(readFileSync(file)).toString().trim().split('\n').map(line=>line.split(','));
const inputs = UNIVERSE.map(a=>{
const i=header.indexOf(a.short);
const points=rows.filter(r=>Number(r[i])>0).map(r=>({date:r[0],close:Number(r[i])}));
return evaluateAssetEligibility(a,points,points.at(-1).close);
});
const model=computeHybridModel(inputs,{rate:.061449,source:'11 December 2026 study snapshot'});
const report = reportData(model, 'maxsharpe', 100000);
writeFileSync(new URL('../web/public/MPT_Indian_ETF_Detailed_Report.pdf', import.meta.url), await portfolioPDF(report));
writeFileSync(new URL('../web/public/study-model.json',import.meta.url),JSON.stringify(model));
