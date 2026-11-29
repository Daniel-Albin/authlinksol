//! AuthLink: an on-chain registry of NFC-tagged products.
//!
//! The admin approves manufacturers. Manufacturers register each tag by its UID. The first
//! buyer claims a tag with a fresh tap that the AuthLink verifier co-signs, and owners can
//! transfer, or report a tag stolen. Manufacturers can revoke tags for good.

pub mod constants;
pub mod error;
pub mod events;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("6GjV15MAViW1tcFeqGtTrAvreRUsbcuPDHEw6tENMTHg");

#[program]
pub mod authlink {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>, verifier: Pubkey) -> Result<()> {
        instructions::admin::handle_initialize(ctx, verifier)
    }

    pub fn update_config(ctx: Context<UpdateConfig>, new_admin: Option<Pubkey>, new_verifier: Option<Pubkey>) -> Result<()> {
        instructions::admin::handle_update_config(ctx, new_admin, new_verifier)
    }

    pub fn create_manufacturer(ctx: Context<CreateManufacturer>, name: String) -> Result<()> {
        instructions::admin::handle_create_manufacturer(ctx, name)
    }

    pub fn set_manufacturer_active(ctx: Context<SetManufacturerActive>, active: bool) -> Result<()> {
        instructions::admin::handle_set_manufacturer_active(ctx, active)
    }

    pub fn register_tag(ctx: Context<RegisterTag>, uid: [u8; UID_LEN], metadata_hash: [u8; 32]) -> Result<()> {
        instructions::manufacturer::handle_register_tag(ctx, uid, metadata_hash)
    }

    pub fn update_tag_metadata(ctx: Context<ManageTag>, metadata_hash: [u8; 32]) -> Result<()> {
        instructions::manufacturer::handle_update_tag_metadata(ctx, metadata_hash)
    }

    pub fn revoke_tag(ctx: Context<ManageTag>) -> Result<()> {
        instructions::manufacturer::handle_revoke_tag(ctx)
    }

    pub fn claim_tag(ctx: Context<ClaimTag>, counter: u32) -> Result<()> {
        instructions::owner::handle_claim_tag(ctx, counter)
    }

    pub fn transfer_tag(ctx: Context<TransferTag>, new_owner: Pubkey) -> Result<()> {
        instructions::owner::handle_transfer_tag(ctx, new_owner)
    }

    pub fn set_stolen(ctx: Context<SetStolen>, stolen: bool) -> Result<()> {
        instructions::owner::handle_set_stolen(ctx, stolen)
    }
}
