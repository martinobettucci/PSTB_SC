const TRANSACTION_DOCS_BASE = 'https://xrpl.org/docs/references/protocol/transactions/types'
const API_DOCS_BASE = 'https://xrpl.org/docs/references/http-websocket-apis/public-api-methods'

const WALLET_ADDRESS = '__WALLET_ADDRESS__'
const WALLET_PUBLIC_KEY = '__WALLET_PUBLIC_KEY__'

function tx(type, category, summary, template = {}, options = {}) {
  return {
    type,
    category,
    summary,
    docsUrl: `${TRANSACTION_DOCS_BASE}/${type.toLowerCase()}`,
    template: {
      TransactionType: type,
      Account: WALLET_ADDRESS,
      ...template,
    },
    ...options,
  }
}

function api(method, category, categorySlug, summary, params = {}, options = {}) {
  return {
    method,
    category,
    summary,
    docsUrl: `${API_DOCS_BASE}/${categorySlug}/${method}`,
    params,
    ...options,
  }
}

export const XRPL_TRANSACTION_TYPES = [
  tx('AccountDelete', 'Account', 'Delete an account and send the remaining XRP to another address.', {
    Destination: 'rDESTINATIONADDRESS',
  }),
  tx('AccountSet', 'Account', 'Update account flags and other account-level settings.', {
    SetFlag: 8,
  }),
  tx('AMMBid', 'AMM', 'Bid for an AMM auction slot to receive discounted trading fees.', {
    Asset: { currency: 'XRP' },
    Asset2: { currency: 'USD', issuer: 'rISSUERADDRESS' },
  }),
  tx('AMMClawback', 'AMM', 'Claw back issued tokens from a holder who deposited them into an AMM.', {}, {
    note: 'Requires issuer permissions and an amendment-enabled network.',
  }),
  tx('AMMCreate', 'AMM', 'Create an AMM pool for a pair of assets.', {
    Amount: '1000000',
    Amount2: { currency: 'USD', issuer: 'rISSUERADDRESS', value: '10' },
    TradingFee: 500,
  }),
  tx('AMMDelete', 'AMM', 'Delete an AMM whose LP supply has been fully withdrawn.', {
    Asset: { currency: 'XRP' },
    Asset2: { currency: 'USD', issuer: 'rISSUERADDRESS' },
  }),
  tx('AMMDeposit', 'AMM', 'Deposit assets into an AMM and receive LP tokens.', {
    Asset: { currency: 'XRP' },
    Asset2: { currency: 'USD', issuer: 'rISSUERADDRESS' },
    Amount: '1000000',
    Amount2: { currency: 'USD', issuer: 'rISSUERADDRESS', value: '10' },
  }),
  tx('AMMVote', 'AMM', 'Vote on an AMM trading fee.', {
    Asset: { currency: 'XRP' },
    Asset2: { currency: 'USD', issuer: 'rISSUERADDRESS' },
    TradingFee: 500,
  }),
  tx('AMMWithdraw', 'AMM', 'Redeem LP tokens for an AMM share of the underlying assets.', {
    Asset: { currency: 'XRP' },
    Asset2: { currency: 'USD', issuer: 'rISSUERADDRESS' },
  }),
  tx('Batch', 'Advanced', 'Submit up to 8 transactions atomically in a single batch.', {}, {
    note: 'Add the batch fields from the docs page for your exact flow.',
  }),
  tx('CredentialAccept', 'Identity', 'Accept a credential that was provisionally issued to your account.'),
  tx('CredentialCreate', 'Identity', 'Provisionally issue a credential to another account.'),
  tx('CredentialDelete', 'Identity', 'Revoke and remove a credential from the ledger.'),
  tx('CheckCancel', 'Checks', 'Cancel an existing check.', {
    CheckID: 'CHECK_OBJECT_INDEX',
  }),
  tx('CheckCash', 'Checks', 'Cash a check for an exact amount or a flexible minimum.', {
    CheckID: 'CHECK_OBJECT_INDEX',
    Amount: '1000000',
  }),
  tx('CheckCreate', 'Checks', 'Create a check payable to another account.', {
    Destination: 'rDESTINATIONADDRESS',
    SendMax: '1000000',
  }),
  tx('Clawback', 'Tokens', 'Claw back tokens issued by the current account.', {
    Amount: { currency: 'USD', issuer: WALLET_ADDRESS, value: '10' },
  }, {
    note: 'The issuing account must have clawback enabled on the line or token type.',
  }),
  tx('DepositPreauth', 'Account', 'Preauthorize or revoke another account for Deposit Authorization.', {
    Authorize: 'rAUTHORIZEDACCOUNT',
  }),
  tx('DelegateSet', 'Account', 'Grant or revoke delegated transaction permissions for another account.'),
  tx('DIDDelete', 'Identity', 'Delete the account DID document.'),
  tx('DIDSet', 'Identity', 'Create or update the account DID document.', {
    URI: '6469643A7872706C3A313A5F5F57414C4C45545F414444524553535F5F',
  }),
  tx('EscrowCancel', 'Escrow', 'Cancel an expired escrow and return funds to the sender.', {
    Owner: 'rESCROWOWNER',
    OfferSequence: 1,
  }),
  tx('EscrowCreate', 'Escrow', 'Lock XRP or tokens in escrow until a time or condition is met.', {
    Destination: 'rDESTINATIONADDRESS',
    Amount: '1000000',
  }),
  tx('EscrowFinish', 'Escrow', 'Release escrowed funds to the recipient.', {
    Owner: 'rESCROWOWNER',
    OfferSequence: 1,
  }),
  tx('LedgerStateFix', 'System', 'Repair ledger-state corruption on supported networks.', {}, {
    note: 'Operational transaction for specialized recovery scenarios.',
  }),
  tx('LoanBrokerCoverClawback', 'Loans', 'Claw back first-loss capital from a loan broker.'),
  tx('LoanBrokerCoverDeposit', 'Loans', 'Deposit first-loss capital into a loan broker.'),
  tx('LoanBrokerCoverWithdraw', 'Loans', 'Withdraw first-loss capital from a loan broker.'),
  tx('LoanBrokerDelete', 'Loans', 'Delete a loan broker ledger entry.'),
  tx('LoanBrokerSet', 'Loans', 'Create or update a loan broker configuration.'),
  tx('LoanDelete', 'Loans', 'Delete a loan ledger entry.'),
  tx('LoanManage', 'Loans', 'Manage a loan lifecycle such as defaulting or restoring it.'),
  tx('LoanPay', 'Loans', 'Make a payment against an active loan.'),
  tx('LoanSet', 'Loans', 'Create a new loan agreement.'),
  tx('MPTokenAuthorize', 'MPT', 'Authorize receiving or issuing a specific multi-purpose token.'),
  tx('MPTokenIssuanceCreate', 'MPT', 'Create a new multi-purpose token definition.'),
  tx('MPTokenIssuanceDestroy', 'MPT', 'Destroy a multi-purpose token definition.'),
  tx('MPTokenIssuanceSet', 'MPT', 'Update mutable properties on an MPT definition.'),
  tx('NFTokenAcceptOffer', 'NFT', 'Accept a buy, sell, or brokered NFT offer.', {
    NFTokenSellOffer: 'NFT_SELL_OFFER_INDEX',
  }),
  tx('NFTokenBurn', 'NFT', 'Permanently destroy an NFT.', {
    NFTokenID: 'NFTOKENID',
  }),
  tx('NFTokenCancelOffer', 'NFT', 'Cancel one or more NFT offers.', {
    NFTokenOffers: ['NFT_OFFER_INDEX'],
  }),
  tx('NFTokenCreateOffer', 'NFT', 'Create a buy or sell offer for an NFT.', {
    NFTokenID: 'NFTOKENID',
    Amount: '1000000',
    Flags: 1,
  }),
  tx('NFTokenMint', 'NFT', 'Mint a new NFT.', {
    NFTokenTaxon: 0,
    URI: '68747470733A2F2F6578616D706C652E636F6D2F6D657461646174612E6A736F6E',
  }),
  tx('NFTokenModify', 'NFT', 'Modify a dynamic NFT that supports updates.', {
    NFTokenID: 'NFTOKENID',
  }),
  tx('OfferCancel', 'DEX', 'Cancel an existing DEX offer.', {
    OfferSequence: 1,
  }),
  tx('OfferCreate', 'DEX', 'Create a DEX offer between two assets.', {
    TakerPays: '1000000',
    TakerGets: { currency: 'USD', issuer: 'rISSUERADDRESS', value: '10' },
  }),
  tx('OracleDelete', 'Oracle', 'Delete a published oracle.', {
    OracleDocumentID: 1,
  }),
  tx('OracleSet', 'Oracle', 'Create or update a price oracle.', {
    OracleDocumentID: 1,
    Provider: '6F7261636C652D70726F7669646572',
  }),
  tx('Payment', 'Payments', 'Send XRP or issued currency, optionally through conversion paths.', {
    Destination: 'rDESTINATIONADDRESS',
    Amount: '1000000',
  }),
  tx('PaymentChannelClaim', 'Payment Channels', 'Claim, renew, or close funds from a payment channel.', {
    Channel: 'CHANNELID',
    Amount: '1000000',
  }),
  tx('PaymentChannelCreate', 'Payment Channels', 'Open a new payment channel.', {
    Destination: 'rDESTINATIONADDRESS',
    Amount: '1000000',
    SettleDelay: 86400,
    PublicKey: WALLET_PUBLIC_KEY,
  }),
  tx('PaymentChannelFund', 'Payment Channels', 'Add funds to an existing payment channel.', {
    Channel: 'CHANNELID',
    Amount: '1000000',
  }),
  tx('PermissionedDomainDelete', 'Permissioned DEX', 'Delete a permissioned domain.'),
  tx('PermissionedDomainSet', 'Permissioned DEX', 'Create or update a permissioned domain.'),
  tx('SetRegularKey', 'Account', 'Set or remove a regular signing key.', {
    RegularKey: 'rREGULARKEYADDRESS',
  }),
  tx('SignerListSet', 'Account', 'Create, update, or remove a multisigning list.', {
    SignerQuorum: 2,
    SignerEntries: [
      { SignerEntry: { Account: 'rSIGNERONE', SignerWeight: 1 } },
      { SignerEntry: { Account: 'rSIGNERTWO', SignerWeight: 1 } },
    ],
  }),
  tx('TicketCreate', 'Account', 'Reserve future sequence numbers as tickets.', {
    TicketCount: 1,
  }),
  tx('TrustSet', 'Tokens', 'Create or update a trust line.', {
    LimitAmount: { currency: 'USD', issuer: 'rISSUERADDRESS', value: '1000' },
  }),
  tx('VaultClawback', 'Vaults', 'Claw back tokens from a vault.', {}, {
    note: 'Vault operations require a network that supports the vault amendment set.',
  }),
  tx('VaultCreate', 'Vaults', 'Create a vault ledger object.'),
  tx('VaultDelete', 'Vaults', 'Delete an existing vault.'),
  tx('VaultDeposit', 'Vaults', 'Deposit assets into a vault in exchange for shares.'),
  tx('VaultSet', 'Vaults', 'Update the configuration of a single-asset vault.'),
  tx('VaultWithdraw', 'Vaults', 'Redeem vault shares for the underlying assets.'),
  tx('XChainAccountCreateCommit', 'Cross-chain', 'Commit funds to create an account on another chain.'),
  tx('XChainAddAccountCreateAttestation', 'Cross-chain', 'Add an attestation for a cross-chain account-create commit.'),
  tx('XChainAddClaimAttestation', 'Cross-chain', 'Add an attestation for a cross-chain claim.'),
  tx('XChainClaim', 'Cross-chain', 'Claim value on the destination chain.'),
  tx('XChainCommit', 'Cross-chain', 'Commit value from the source chain.'),
  tx('XChainCreateBridge', 'Cross-chain', 'Create a bridge between two XRPL-compatible chains.'),
  tx('XChainCreateClaimID', 'Cross-chain', 'Create a cross-chain claim identifier.'),
  tx('XChainModifyBridge', 'Cross-chain', 'Update bridge parameters.'),
]

export const XRPL_API_METHODS = [
  api('account_channels', 'Account', 'account-methods', 'List payment channels opened by an account.', {
    account: WALLET_ADDRESS,
  }),
  api('account_currencies', 'Account', 'account-methods', 'List currencies the account can send and receive.', {
    account: WALLET_ADDRESS,
  }),
  api('account_info', 'Account', 'account-methods', 'Fetch the core ledger state for an account.', {
    account: WALLET_ADDRESS,
    ledger_index: 'validated',
  }),
  api('account_lines', 'Account', 'account-methods', 'Fetch trust lines for an account.', {
    account: WALLET_ADDRESS,
    ledger_index: 'validated',
  }),
  api('account_nfts', 'Account', 'account-methods', 'List NFTs owned by an account.', {
    account: WALLET_ADDRESS,
  }),
  api('account_objects', 'Account', 'account-methods', 'List ledger objects owned by an account.', {
    account: WALLET_ADDRESS,
  }),
  api('account_offers', 'Account', 'account-methods', 'List DEX offers owned by an account.', {
    account: WALLET_ADDRESS,
  }),
  api('account_tx', 'Account', 'account-methods', 'Fetch recent transactions for an account.', {
    account: WALLET_ADDRESS,
    ledger_index_min: -1,
    ledger_index_max: -1,
    limit: 20,
  }),
  api('gateway_balances', 'Account', 'account-methods', 'Summarize balances issued by a gateway account.', {
    account: WALLET_ADDRESS,
  }),
  api('noripple_check', 'Account', 'account-methods', 'Check Default Ripple and No Ripple recommendations.', {
    account: WALLET_ADDRESS,
  }),
  api('ledger', 'Ledger', 'ledger-methods', 'Fetch a ledger header and optionally its transactions.', {
    ledger_index: 'validated',
  }),
  api('ledger_closed', 'Ledger', 'ledger-methods', 'Fetch the latest closed ledger index.'),
  api('ledger_current', 'Ledger', 'ledger-methods', 'Fetch the current in-progress ledger index.'),
  api('ledger_data', 'Ledger', 'ledger-methods', 'Fetch raw ledger state data for a ledger.', {
    ledger_index: 'validated',
    limit: 20,
  }),
  api('ledger_entry', 'Ledger', 'ledger-methods', 'Fetch a single ledger object by identifying fields.', {
    account_root: WALLET_ADDRESS,
  }),
  api('submit', 'Transactions', 'transaction-methods', 'Submit a signed transaction blob to the network.', {
    tx_blob: '12000022800000002400000001201B0000000068400000000000000A7321...',
  }),
  api('submit_multisigned', 'Transactions', 'transaction-methods', 'Submit a multi-signed transaction.', {
    tx_json: {},
  }, {
    adminOnly: true,
  }),
  api('transaction_entry', 'Transactions', 'transaction-methods', 'Fetch a transaction from a specific ledger.', {
    tx_hash: 'TRANSACTION_HASH',
    ledger_index: 'validated',
  }),
  api('tx', 'Transactions', 'transaction-methods', 'Fetch a transaction by hash.', {
    transaction: 'TRANSACTION_HASH',
  }),
  api('sign', 'Transactions', 'transaction-methods', 'Ask a rippled server with public signing enabled to sign a transaction.', {
    secret: 's████████████████',
    tx_json: {},
  }, {
    adminOnly: true,
  }),
  api('sign_for', 'Transactions', 'transaction-methods', 'Contribute a signature for multisigning.', {
    account: WALLET_ADDRESS,
    secret: 's████████████████',
    tx_json: {},
  }, {
    adminOnly: true,
  }),
  api('amm_info', 'Pathfinding', 'path-and-order-book-methods', 'Fetch AMM state for an asset pair.', {
    asset: { currency: 'XRP' },
    asset2: { currency: 'USD', issuer: 'rISSUERADDRESS' },
  }),
  api('book_offers', 'Pathfinding', 'path-and-order-book-methods', 'Fetch DEX offers between two asset pairs.', {
    taker_gets: { currency: 'XRP' },
    taker_pays: { currency: 'USD', issuer: 'rISSUERADDRESS' },
  }),
  api('deposit_authorized', 'Pathfinding', 'path-and-order-book-methods', 'Check if one account is authorized to pay another.', {
    source_account: WALLET_ADDRESS,
    destination_account: 'rDESTINATIONADDRESS',
  }),
  api('nft_buy_offers', 'Pathfinding', 'path-and-order-book-methods', 'List buy offers for an NFT.', {
    nft_id: 'NFTOKENID',
  }),
  api('nft_sell_offers', 'Pathfinding', 'path-and-order-book-methods', 'List sell offers for an NFT.', {
    nft_id: 'NFTOKENID',
  }),
  api('path_find', 'Pathfinding', 'path-and-order-book-methods', 'Open a live pathfinding stream on the current connection.', {
    subcommand: 'create',
    source_account: WALLET_ADDRESS,
    destination_account: 'rDESTINATIONADDRESS',
    destination_amount: '1000000',
  }, {
    requiresLiveConnection: true,
  }),
  api('ripple_path_find', 'Pathfinding', 'path-and-order-book-methods', 'Run a one-shot pathfinding request.', {
    source_account: WALLET_ADDRESS,
    destination_account: 'rDESTINATIONADDRESS',
    destination_amount: '1000000',
  }),
  api('channel_verify', 'Payment Channels', 'payment-channel-methods', 'Verify a payment channel claim signature.', {
    channel_id: 'CHANNELID',
    amount: '1',
    signature: '3045...',
    public_key: WALLET_PUBLIC_KEY,
  }),
  api('channel_authorize', 'Payment Channels', 'payment-channel-methods', 'Ask a signing-enabled server to sign a payment channel claim.', {
    channel_id: 'CHANNELID',
    amount: '1',
    secret: 's████████████████',
  }, {
    adminOnly: true,
  }),
  api('subscribe', 'Subscriptions', 'subscription-methods', 'Subscribe this live connection to ledger, account, or stream updates.', {
    streams: ['ledger'],
  }, {
    requiresLiveConnection: true,
  }),
  api('unsubscribe', 'Subscriptions', 'subscription-methods', 'Remove active subscriptions from the live connection.', {
    streams: ['ledger'],
  }, {
    requiresLiveConnection: true,
  }),
  api('fee', 'Server Info', 'server-info-methods', 'Fetch the current recommended transaction cost.'),
  api('feature', 'Server Info', 'server-info-methods', 'Inspect amendment support on the connected server.', {
    feature: 'AMM',
  }),
  api('server_info', 'Server Info', 'server-info-methods', 'Fetch current rippled server status.', {
    counters: false,
  }, {
    note: 'Clio servers also support server_info with a Clio-specific response shape.',
  }),
  api('server_state', 'Server Info', 'server-info-methods', 'Fetch machine-readable rippled server status.'),
  api('server_definitions', 'Server Info', 'server-info-methods', 'Fetch canonical XRPL field/type definitions.'),
  api('manifest', 'Server Info', 'server-info-methods', 'Fetch the latest validator manifest for a public key.', {
    public_key: WALLET_PUBLIC_KEY,
  }),
  api('nft_info', 'Clio', 'clio-methods', 'Fetch NFT state using a Clio server.', {
    nft_id: 'NFTOKENID',
  }),
  api('nft_history', 'Clio', 'clio-methods', 'Fetch NFT transfer history using a Clio server.', {
    nft_id: 'NFTOKENID',
  }),
  api('nfts_by_issuer', 'Clio', 'clio-methods', 'List NFTs minted by an issuer using a Clio server.', {
    issuer: WALLET_ADDRESS,
  }),
  api('json', 'Utility', 'utility-methods', 'Proxy an arbitrary command through rippled JSON mode.', {
    method: 'server_info',
    params: [{}],
  }, {
    note: 'Commandline-only helper in the docs. Browser support depends on the server.',
  }),
  api('ping', 'Utility', 'utility-methods', 'Confirm connectivity with the current server.'),
  api('random', 'Utility', 'utility-methods', 'Request a random number from the server.'),
  api('vault_info', 'Vaults', 'vault-methods', 'Fetch vault information.', {
    vault_id: 'VAULTID',
  }),
]

export const XRPL_TRANSACTION_TYPE_COUNT = XRPL_TRANSACTION_TYPES.length
export const XRPL_API_METHOD_COUNT = XRPL_API_METHODS.length

export const WALLET_PLACEHOLDERS = {
  WALLET_ADDRESS,
  WALLET_PUBLIC_KEY,
}
