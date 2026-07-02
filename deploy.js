const fs      = require('fs');
const path    = require('path');
const solc    = require('solc');
const ethers  = require('ethers');

const GANACHE_URL     = 'http://127.0.0.1:7545';
const DEPLOYER_INDEX  = 0; // compte Ganache #0 (owner)

async function main() {
  // ── 1. Compile ──────────────────────────────────────────────────────────────
  console.log('Compilation de Library.sol…');
  const source = fs.readFileSync(path.join(__dirname, 'Library.sol'), 'utf8');

  const input = {
    language: 'Solidity',
    sources: { 'Library.sol': { content: source } },
    settings: { outputSelection: { '*': { '*': ['abi', 'evm.bytecode'] } } },
  };

  const output = JSON.parse(solc.compile(JSON.stringify(input)));

  if (output.errors) {
    const errors = output.errors.filter(e => e.severity === 'error');
    if (errors.length) {
      errors.forEach(e => console.error(e.formattedMessage));
      process.exit(1);
    }
    output.errors.forEach(e => console.warn(' ', e.formattedMessage));
  }

  const contract  = output.contracts['Library.sol']['Library'];
  const abi       = contract.abi;
  const bytecode  = contract.evm.bytecode.object;
  console.log('  Compilation OK — bytecode:', bytecode.length / 2, 'bytes');

  // ── 2. Connexion à Ganache ──────────────────────────────────────────────────
  console.log(`\nConnexion à Ganache (${GANACHE_URL})…`);
  const provider = new ethers.providers.JsonRpcProvider(GANACHE_URL);
  const network  = await provider.getNetwork();
  console.log(`  Chain ID : ${network.chainId}`);

  const signer   = provider.getSigner(DEPLOYER_INDEX);
  const from     = await signer.getAddress();
  const balance  = await provider.getBalance(from);
  console.log(`  Compte   : ${from}`);
  console.log(`  Balance  : ${ethers.utils.formatEther(balance)} ETH`);

  // ── 3. Déploiement ──────────────────────────────────────────────────────────
  console.log('\nDéploiement du contrat…');
  const factory = new ethers.ContractFactory(abi, bytecode, signer);
  const deployed = await factory.deploy();
  console.log(`  Tx hash  : ${deployed.deployTransaction.hash}`);
  await deployed.deployed();
  console.log(`\n  Contrat déployé à : ${deployed.address}`);

  // ── 4. Mise à jour de app.js ────────────────────────────────────────────────
  const appPath = path.join(__dirname, 'app.js');
  let appJs     = fs.readFileSync(appPath, 'utf8');
  appJs = appJs.replace(
    /const CONTRACT_ADDRESS\s*=\s*"0x[0-9a-fA-F]+"/,
    `const CONTRACT_ADDRESS  = "${deployed.address}"`
  );
  fs.writeFileSync(appPath, appJs);
  console.log('  app.js mis à jour avec la nouvelle adresse.');

  // ── 5. Vérification rapide ──────────────────────────────────────────────────
  console.log('\nVérification…');
  const lib   = new ethers.Contract(deployed.address, abi, signer);
  const owner = await lib.owner();
  console.log(`  owner() = ${owner}`);
  console.log(owner.toLowerCase() === from.toLowerCase() ? '  OK — owner correct' : '  ERREUR owner inattendu');

  console.log('\nDéploiement terminé.');
}

main().catch(err => { console.error(err); process.exit(1); });
