
const { FullWallet, LightWallet } = require('./wallets');
const EC = require('elliptic').ec;
const ec = new EC('secp256k1');

// Create a full wallet (miner)
const fullWallet = new FullWallet('6daa16873977dc4f788e7fa1e33c277316b5b30d56fe77ccccc22badf3d2fe36');

// Create two light wallets
const lightWallet1 = new LightWallet('b1a1e1d1c1f1e1d1c1b1a1e1d1c1f1e1d1c1b1a1e1d1c1f1e1d1c1b1a1e1d1c1');
const lightWallet2 = new LightWallet('c2b2a2d2e2f2d2e2c2b2a2d2e2f2d2e2c2b2a2d2e2f2d2e2c2b2a2d2e2f2d2e2');


// Helper to mine blocks for a wallet to reach 300 coins
function mineForWallet(wallet, fullWallet, targetAmount) {
	while (fullWallet.blockchain.getBalanceOfAddress(wallet.address) < targetAmount) {
		fullWallet.blockchain.minePendingTransactions(wallet.address);
	}
}

// Mine for each wallet
mineForWallet(fullWallet, fullWallet, 300);
mineForWallet(lightWallet1, fullWallet, 300);
mineForWallet(lightWallet2, fullWallet, 300);

console.log('\nBalances after mining:');
console.log('FullWallet:', fullWallet.getBalance());
console.log('LightWallet1:', lightWallet1.getBalance(fullWallet));
console.log('LightWallet2:', lightWallet2.getBalance(fullWallet));

// Create 30 transactions between wallets
const wallets = [fullWallet, lightWallet1, lightWallet2];
const transactions = [];
let txCount = 0;
for (let i = 0; i < 30; i++) {
	// Pick sender and receiver
	const senderIdx = i % 3;
	const receiverIdx = (i + 1) % 3;
	const sender = wallets[senderIdx];
	const receiver = wallets[receiverIdx];
	// Amount between 1 and 10
	const amount = Math.floor(Math.random() * 10) + 1;
	let tx;
	if (sender instanceof FullWallet) {
		tx = sender.createTransaction(receiver.address, amount, fullWallet.address);
	} else {
		tx = sender.createTransaction(receiver.address, amount, fullWallet, fullWallet.address);
	}
	transactions.push({
		from: tx.fromAddress,
		to: tx.toAddress,
		amount: tx.amount,
		witness: tx.witness
	});
	// Direct Bloom filter test after transaction creation
	const txHash = tx.calculateHash();
	console.log(`Bloom filter contains tx #${i + 1}?`, fullWallet.bloomFilter.contains(txHash));
	txCount++;
	// Mine after every 4 transactions
	if (txCount === 4) {
		fullWallet.mine();
		txCount = 0;
	}
}
// If there are leftover transactions, mine them
if (txCount > 0) {
	fullWallet.mine();
}



// Save transactions to JSON file with block info
const fs = require('fs');
const blockchain = fullWallet.blockchain;
const txWithBlock = [];
blockchain.chain.forEach((block, blockIdx) => {
	// Skip genesis block (usually has no transactions)
	if (blockIdx === 0) return;
	const prevHash = blockIdx > 0 ? blockchain.chain[blockIdx - 1].hash : null;
	block.transactions.forEach(tx => {
		txWithBlock.push({
			block: blockIdx,
			blockHash: block.hash,
			previousBlockHash: prevHash,
			from: tx.fromAddress,
			to: tx.toAddress,
			amount: tx.amount,
			witness: tx.witness
		});
	});
});
fs.writeFileSync('transactions.json', JSON.stringify(txWithBlock, null, 2));
console.log('Saved transactions with block info to transactions.json');

// Show total coins in the network and total coins mined
const totalMined = blockchain.getTotalMined();
const totalBurned = blockchain.getTotalBurned();
const totalInNetwork = totalMined - totalBurned;
console.log(`Total coins mined on the network: ${totalMined}`);
console.log(`Total coins burned on the network: ${totalBurned}`);
console.log(`Total coins currently in the network: ${totalInNetwork}`);


console.log('\nBalance of fullWallet:', fullWallet.getBalance());
console.log('Balance of lightWallet1:', lightWallet1.getBalance(fullWallet));
console.log('Balance of lightWallet2:', lightWallet2.getBalance(fullWallet));
console.log('Is chain valid?', fullWallet.blockchain.isChainValid());


// Merkle tree test
const latestBlock = fullWallet.blockchain.getLatestBlock();
const merkleTree = new (require('./wallets').MerkleTree)(latestBlock.transactions);
console.log('Merkle Root:', merkleTree.root);

// Test LightWallet.hasTransaction
if (transactions.length > 0) {
	// Use the first transaction as a test
	const testTx = transactions[0];
	// Recreate a Transaction object for hash comparison
	const { Transaction } = require('./blockchain');
	const txObj = new Transaction(testTx.from, testTx.to, testTx.amount, testTx.witness);
	const result = lightWallet1.hasTransaction(txObj);
	console.log('lightWallet1 has first transaction?', result);}
// Bloom filter test
// Use a transaction that was actually added to the filter
let foundTx = null;
for (const block of fullWallet.blockchain.chain) {
	for (const tx of block.transactions) {
		if (tx.fromAddress === fullWallet.address || tx.toAddress === fullWallet.address) {
			foundTx = tx;
			break;
		}
	}
	if (foundTx) break;
}
if (foundTx) {
	const txHash = foundTx.calculateHash();
	console.log('Bloom filter contains tx?', fullWallet.bloomFilter.contains(txHash));
} else {
	console.log('No transaction found for Bloom filter test.');
}
console.log('Bloom filter contains random hash?', fullWallet.bloomFilter.contains('randomhash123'));



