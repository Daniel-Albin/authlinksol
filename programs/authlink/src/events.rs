use anchor_lang::prelude::*;

use crate::{constants::UID_LEN, state::TagStatus};

#[event]
pub struct ManufacturerCreated {
    pub manufacturer: Pubkey,
    pub authority: Pubkey,
    pub name: String,
}

#[event]
pub struct ManufacturerStatusChanged {
    pub manufacturer: Pubkey,
    pub active: bool,
}

#[event]
pub struct TagRegistered {
    pub tag: Pubkey,
    pub uid: [u8; UID_LEN],
    pub manufacturer: Pubkey,
    pub metadata_hash: [u8; 32],
}

#[event]
pub struct TagMetadataUpdated {
    pub tag: Pubkey,
    pub metadata_hash: [u8; 32],
}

#[event]
pub struct TagStatusChanged {
    pub tag: Pubkey,
    pub status: TagStatus,
    pub by: Pubkey,
}

#[event]
pub struct TagClaimed {
    pub tag: Pubkey,
    pub owner: Pubkey,
    pub counter: u32,
}

#[event]
pub struct TagTransferred {
    pub tag: Pubkey,
    pub from: Pubkey,
    pub to: Pubkey,
}
