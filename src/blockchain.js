
const SHA256 = require('crypto-js/sha256');
const EC = require('elliptic').ec;
const ec = new EC('secp256k1');


class Transaction{
    constructor(fromAddress, toAddress, amount, witness = null) {
        this.fromAddress = fromAddress;
        this.toAddress = toAddress;
        this.amount = amount;
        // SegWit: witness field stores signature
        this.witness = witness;
    }

    // SegWit: hash excludes witness data
    calculateHash() {
        return SHA256(this.fromAddress + this.toAddress + this.amount).toString();
    }

    // SegWit: signature stored in witness
    signTransaction(signingKey) {
        if (signingKey.getPublic('hex') !== this.fromAddress) {
            throw new Error('You cannot sign transactions for other wallets!');
        }
        const hashTx = this.calculateHash();
        const sig = signingKey.sign(hashTx, 'base64');
        this.witness = sig.toDER('hex');
    }

    isValid() {
        if (this.fromAddress === null) return true;
        if (!this.witness || this.witness.length === 0) {
            throw new Error('No witness (signature) in this transaction');
        }
        const publicKey = ec.keyFromPublic(this.fromAddress, 'hex');
        return publicKey.verify(this.calculateHash(), this.witness);
    }
}

class Block{
    constructor(timestamp, transactions, previousHash = ''){
        this.timestamp = timestamp;
        this.transactions = Array.isArray(transactions) ? transactions : [transactions];
        this.previousHash = previousHash;
        this.nonce = 0;
        this.hash = this.calculateHash();
    }
    calculateHash(){
        return SHA256(this.previousHash + this.timestamp + JSON.stringify(this.transactions) + this.nonce).toString();
    }
    mineBlock(difficulty){
        while(this.hash.substring(0, difficulty) !== Array(difficulty + 1).join("0")){
            this.nonce++;
            this.hash = this.calculateHash();
        }
        console.log("BLOCK MINED: " + this.hash);
    }

    hasValidTransactions(){
        for(const tx of this.transactions){
            if(!tx.isValid()){
                return false;
            }
        }
         return true;
    
    }   
}

class Blockchain{
    constructor(){
        this.chain = [this.createGenesisBlock()];
        this.difficulty = 3;
        this.pendingTransactions = [];
        this.miningReward = 50;
    }
    createGenesisBlock(){
        return new Block("01/01/2024", [], "0");
    }
    getLatestBlock(){
        return this.chain[this.chain.length - 1];
    }
    minePendingTransactions(miningRewardAddress){
        let block = new Block(Date.now(), this.pendingTransactions);
        block.previousHash = this.getLatestBlock().hash;
        block.mineBlock(this.difficulty);

        console.log('Block successfully mined!');
        this.chain.push(block);
        this.pendingTransactions = [
            new Transaction(null, miningRewardAddress, this.miningReward)
        ];
    }

    addTransaction(transaction){

        // Allow burn transactions (toAddress === null)
        if(!transaction.fromAddress || (transaction.toAddress === undefined)){
            throw new Error('Transaction must include from address');
        }
        if(!transaction.isValid()){
            throw new Error('Cannot add invalid transaction to chain');
        }

        this.pendingTransactions.push(transaction);
    }
    getBalanceOfAddress(address){
        let balance = 0;
        for(const block of this.chain){
            for(const trans of block.transactions){
                if(trans.fromAddress === address){
                    balance -= trans.amount;
                }
                if(trans.toAddress === address){
                    balance += trans.amount;
                }
            }
        }
        return balance;
    }
    isChainValid(){
        for(let i = 1; i < this.chain.length; i++){
            const currentBlock = this.chain[i];
            const previousBlock = this.chain[i - 1];
            if(!currentBlock.hasValidTransactions()){
                return false;
            }
            if(currentBlock.hash !== currentBlock.calculateHash()){
                return false;
            }
            if(currentBlock.previousHash !== previousBlock.hash){
                return false;
            }
        }

        return true;
    }

    // Get all transactions in the chain
    getAllTransactions() {
        let txs = [];
        for (const block of this.chain) {
            txs = txs.concat(block.transactions);
        }
        return txs;
    }

    // Get total coins mined (sum of mining rewards)
    getTotalMined() {
        let total = 0;
        for (const block of this.chain) {
            for (const tx of block.transactions) {
                if (tx.fromAddress === null && tx.amount === this.miningReward) {
                    total += tx.amount;
                }
            }
        }
        return total;
    }

    // Get total coins burned (sum of burn transactions)
    getTotalBurned() {
        let total = 0;
        for (const block of this.chain) {
            for (const tx of block.transactions) {
                if (tx.toAddress === null) {
                    total += tx.amount;
                }
            }
        }
        return total;
    }

    // Get balances for all addresses
    getAllBalances() {
        const balances = {};
        for (const block of this.chain) {
            for (const tx of block.transactions) {
                if (tx.fromAddress) {
                    if (!balances[tx.fromAddress]) balances[tx.fromAddress] = 0;
                    balances[tx.fromAddress] -= tx.amount;
                }
                if (tx.toAddress) {
                    if (!balances[tx.toAddress]) balances[tx.toAddress] = 0;
                    balances[tx.toAddress] += tx.amount;
                }
            }
        }
        return balances;
    }
}
module.exports = {
    Blockchain,
    Transaction
};

