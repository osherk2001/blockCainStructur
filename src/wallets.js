    
    
 
// wallets.js
// Implements FullWallet and LightWallet classes for the blockchain system.
// Includes MerkleTree and BloomFilter utilities for FullWallet.

const { Blockchain, Transaction } = require('./blockchain');
const EC = require('elliptic').ec;
const ec = new EC('secp256k1');

// Simple Merkle Tree implementation for demonstration
class MerkleTree {
    constructor(transactions) {
        this.leaves = transactions.map(tx => tx.calculateHash());
        this.root = this.buildTree(this.leaves);
    }
    buildTree(leaves) {
        if (leaves.length === 1) return leaves[0];
        const nextLevel = [];
        for (let i = 0; i < leaves.length; i += 2) {
            if (i + 1 < leaves.length) {
                nextLevel.push(this.hashPair(leaves[i], leaves[i + 1]));
            } else {
                nextLevel.push(leaves[i]);
            }
        }
        return this.buildTree(nextLevel);
    }
    hashPair(a, b) {
        const SHA256 = require('crypto-js/sha256');
        return SHA256(a + b).toString();
    }
}

// Simple Bloom Filter implementation for demonstration
class BloomFilter {
    constructor(size = 100) {
        this.size = size;
        this.bits = Array(size).fill(false);
    }
    _hashes(item) {
        const SHA256 = require('crypto-js/sha256');
        const hash1 = parseInt(SHA256(item).toString().slice(0, 8), 16) % this.size;
        const hash2 = parseInt(SHA256(item).toString().slice(8, 16), 16) % this.size;
        return [hash1, hash2];
    }
    add(item) {
        for (const h of this._hashes(item)) {
            this.bits[h] = true;
        }
    }
    contains(item) {
        return this._hashes(item).every(h => this.bits[h]);
    }
}

// FullWallet: mines, stores full chain, uses MerkleTree and BloomFilter
class FullWallet {
    constructor(privateKey) {
        this.key = ec.keyFromPrivate(privateKey);
        this.address = this.key.getPublic('hex');
        this.blockchain = new Blockchain();
        this.merkleTree = null;
        this.bloomFilter = new BloomFilter();
    }
    // Check if wallet has enough balance for amount + fees
    hasEnoughBalance(amount, fees = 0) {
        return this.getBalance() >= (amount + fees);
    }

    createTransaction(toAddress, amount, minerAddress = null) {
        const burnFee = 2;
        const minerFee = 3;
        const totalRequired = amount + burnFee + minerFee;
        if (!this.hasEnoughBalance(amount, burnFee + minerFee)) {
            throw new Error('Insufficient balance for transaction and fees');
        }
        // Main transaction
        const tx = new Transaction(this.address, toAddress, amount);
        tx.signTransaction(this.key);
        this.blockchain.addTransaction(tx);
        this.bloomFilter.add(tx.calculateHash());
        // Burn fee transaction (sent to null)
        const burnTx = new Transaction(this.address, null, burnFee);
        burnTx.signTransaction(this.key);
        this.blockchain.addTransaction(burnTx);
        this.bloomFilter.add(burnTx.calculateHash());
        // Miner fee transaction (sent to miner)
        if (minerAddress) {
            const minerTx = new Transaction(this.address, minerAddress, minerFee);
            minerTx.signTransaction(this.key);
            this.blockchain.addTransaction(minerTx);
            this.bloomFilter.add(minerTx.calculateHash());
        }
        return tx;
    }
    mine() {
        this.blockchain.minePendingTransactions(this.address);
        // Update Merkle tree for latest block
        const latestBlock = this.blockchain.getLatestBlock();
        this.merkleTree = new MerkleTree(latestBlock.transactions);
    }
    getBalance() {
        return this.blockchain.getBalanceOfAddress(this.address);
    }
    hasTransaction(tx) {
        return this.bloomFilter.contains(tx.calculateHash());
    }
}

// LightWallet: only tracks own transactions
class LightWallet {
    constructor(privateKey) {
        this.key = ec.keyFromPrivate(privateKey);
        this.address = this.key.getPublic('hex');
        this.transactions = [];
    }
    hasEnoughBalance(amount, fees = 0, fullWallet) {
        return this.getBalance(fullWallet) >= (amount + fees);
    }

    createTransaction(toAddress, amount, fullWallet, minerAddress = null) {
        const burnFee = 2;
        const minerFee = 3;
        const totalRequired = amount + burnFee + minerFee;
        if (!this.hasEnoughBalance(amount, burnFee + minerFee, fullWallet)) {
            throw new Error('Insufficient balance for transaction and fees');
        }
        // Main transaction
        const tx = new Transaction(this.address, toAddress, amount);
        tx.signTransaction(this.key);
        fullWallet.blockchain.addTransaction(tx);
        this.transactions.push(tx);
        // Burn fee transaction (sent to null)
        const burnTx = new Transaction(this.address, null, burnFee);
        burnTx.signTransaction(this.key);
        fullWallet.blockchain.addTransaction(burnTx);
        // Miner fee transaction (sent to miner)
        if (minerAddress) {
            const minerTx = new Transaction(this.address, minerAddress, minerFee);
            minerTx.signTransaction(this.key);
            fullWallet.blockchain.addTransaction(minerTx);
        }
        return tx;
    }
    receiveTransaction(tx) {
        if (tx.toAddress === this.address) {
            this.transactions.push(tx);
        }
    }
    getBalance(fullWallet) {
        return fullWallet.blockchain.getBalanceOfAddress(this.address);
    }
       hasTransaction(tx) {
        const txHash = tx.calculateHash();
        return this.transactions.some(t => t.calculateHash() === txHash);
    }
}

// Linked list for full nodes
class FullNode {
    constructor(wallet) {
        this.wallet = wallet;
        this.next = null;
    }
}

class FullNodeList {
    constructor() {
        this.head = null;
    }
    add(wallet) {
        const node = new FullNode(wallet);
        node.next = this.head;
        this.head = node;
    }
    forEach(callback) {
        let current = this.head;
        while (current) {
            callback(current.wallet);
            current = current.next;
        }
    }
}

module.exports = {
    FullWallet,
    LightWallet,
    MerkleTree,
    BloomFilter,
    FullNodeList
};
