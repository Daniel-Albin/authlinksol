use anchor_lang::prelude::*;

use crate::constants::{MAX_NAME_LEN, UID_LEN};

/// Global settings. One per deployment, created by the program's upgrade authority.
#[account]
#[derive(InitSpace)]
pub struct Config {
    /// Approves and suspends manufacturers.
    pub admin: Pubkey,
    /// The AuthLink server's key. It co-signs a claim only after checking a fresh, genuine tap,
    /// which is how the chain knows the claimer is physically holding the product.
    pub verifier: Pubkey,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Manufacturer {
    /// Signs tag registrations. Can be the manufacturer's own wallet or a key AuthLink holds for them.
    pub authority: Pubkey,
    #[max_len(MAX_NAME_LEN)]
    pub name: String,
    pub active: bool,
    pub tag_count: u64,
    pub created_at: i64,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum TagStatus {
    Active,
    /// Reported stolen by the owner (or by the manufacturer before it's sold). Reversible.
    Stolen,
    /// Pulled by the manufacturer (recall, defective tag). Permanent.
    Revoked,
}

/// One physical NFC tag, addressed by its 7-byte UID.
#[account]
#[derive(InitSpace)]
pub struct Tag {
    pub uid: [u8; UID_LEN],
    /// The Manufacturer account that registered it.
    pub manufacturer: Pubkey,
    /// None until the first buyer claims it.
    pub owner: Option<Pubkey>,
    pub status: TagStatus,
    /// SHA-256 of the product details kept off-chain, so edits to them are detectable.
    pub metadata_hash: [u8; 32],
    /// The tag's read counter from the last claim. Claims must use a newer tap.
    pub last_counter: u32,
    pub transfer_count: u32,
    pub registered_at: i64,
    pub bump: u8,
}
