import { execFileSync } from 'node:child_process';
import { contractGroups, verifyContractRegistry, contractPartition } from '../verification/contract-registry.mjs';

const registry = verifyContractRegistry();
const args=process.argv.slice(2);
const partitionArgs=args.filter(arg=>arg.startsWith('--partition='));
if(partitionArgs.length>1)throw new Error('Specify at most one contract partition');
const partition=partitionArgs[0]?.slice('--partition='.length)??'all';
const requested=args.filter(arg=>!arg.startsWith('--partition='));
const groups = requested.length ? requested : Object.keys(contractGroups);
if(partition!=='all'&&(groups.length!==1||groups[0]!=='integration'))throw new Error('Integration partitions require the integration group only');
const failures = [];
for (const group of groups) {
    const registered = contractGroups[group];
    if (!registered) throw new Error(`Unknown contract group: ${group}`);
    const files=contractPartition(group,partition);
    console.log('CONTRACT_PARTITION '+JSON.stringify({group,partition,files:files.length,total:registered.length}));
    const groupFailures = [];
    for (const file of files) {
        const started = process.hrtime.bigint();
        let passed = false;
        try {
            execFileSync(process.execPath, [
                '--no-warnings',
                '--experimental-loader',
                './verification/import-loader.mjs',
                `verification/${file}`
            ], { stdio: 'inherit' });
            passed = true;
        } catch (error) {
            const issue = { group, partition, file, status: error.status ?? null, signal:error.signal??null, code:error.code??null };
            groupFailures.push(file);
            failures.push(issue);
            console.error('CONTRACT_FAILURE ' + JSON.stringify(issue));
        } finally {
            const seconds = Math.round(Number(process.hrtime.bigint() - started) / 1e7) / 100;
            console.log(`CONTRACT_TIMING ${JSON.stringify({ group, file, seconds, passed })}`);
        }
    }
    if (!groupFailures.length)
        console.log(`PASS current contracts: ${group} (${files.length} gates).`);
    else console.error(`FAIL current contracts: ${group} (${groupFailures.length}/${files.length} failed): ${groupFailures.join(', ')}`);
}
if (failures.length)
    throw new Error(`Contract verification failed (${failures.length}): ${failures.map(item => item.group + '/' + item.file).join(', ')}`);
console.log(
    `PASS verification registry: ${registry.ownedCount} executable gates; `
    + `${registry.contractCount} source contracts, ${registry.browserCount} browser contracts, `
    + `${registry.releaseCount} release-specific contract.`
);
