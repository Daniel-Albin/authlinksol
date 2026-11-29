use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::AuthlinkError,
    events::{TagMetadataUpdated, TagRegistered, TagStatusChanged},
    state::{Manufacturer, Tag, TagStatus},
};

#[derive(Accounts)]
#[instruction(uid: [u8; UID_LEN])]
pub struct RegisterTag<'info> {
    #[account(
        mut,
        seeds = [MANUFACTURER_SEED, authority.key().as_ref()],
        bump = manufacturer.bump,
        has_one = authority @ AuthlinkError::Unauthorized,
    )]
    pub manufacturer: Account<'info, Manufacturer>,
    #[account(mut)]
    pub authority: Signer<'info>,
    /// Seeded by the UID, so a UID can only ever be registered once.
    #[account(init, payer = authority, space = 8 + Tag::INIT_SPACE, seeds = [TAG_SEED, uid.as_ref()], bump)]
    pub tag: Account<'info, Tag>,
    pub system_program: Program<'info, System>,
}

pub fn handle_register_tag(ctx: Context<RegisterTag>, uid: [u8; UID_LEN], metadata_hash: [u8; 32]) -> Result<()> {
    let manufacturer = &mut ctx.accounts.manufacturer;
    require!(manufacturer.active, AuthlinkError::ManufacturerSuspended);
    manufacturer.tag_count = manufacturer.tag_count.checked_add(1).unwrap();

    ctx.accounts.tag.set_inner(Tag {
        uid,
        manufacturer: manufacturer.key(),
        owner: None,
        status: TagStatus::Active,
        metadata_hash,
        last_counter: 0,
        transfer_count: 0,
        registered_at: Clock::get()?.unix_timestamp,
        bump: ctx.bumps.tag,
    });
    emit!(TagRegistered {
        tag: ctx.accounts.tag.key(),
        uid,
        manufacturer: manufacturer.key(),
        metadata_hash,
    });
    Ok(())
}

/// Shared by the manufacturer's per-tag actions.
#[derive(Accounts)]
pub struct ManageTag<'info> {
    #[account(has_one = authority @ AuthlinkError::Unauthorized)]
    pub manufacturer: Account<'info, Manufacturer>,
    pub authority: Signer<'info>,
    #[account(mut, has_one = manufacturer @ AuthlinkError::Unauthorized)]
    pub tag: Account<'info, Tag>,
}

pub fn handle_update_tag_metadata(ctx: Context<ManageTag>, metadata_hash: [u8; 32]) -> Result<()> {
    require!(ctx.accounts.manufacturer.active, AuthlinkError::ManufacturerSuspended);
    let tag = &mut ctx.accounts.tag;
    require!(tag.status != TagStatus::Revoked, AuthlinkError::TagRevoked);
    tag.metadata_hash = metadata_hash;
    emit!(TagMetadataUpdated {
        tag: tag.key(),
        metadata_hash,
    });
    Ok(())
}

/// Permanent. Still allowed while the manufacturer is suspended, so a recall can't be blocked.
pub fn handle_revoke_tag(ctx: Context<ManageTag>) -> Result<()> {
    let tag = &mut ctx.accounts.tag;
    require!(tag.status != TagStatus::Revoked, AuthlinkError::NoChange);
    tag.status = TagStatus::Revoked;
    emit!(TagStatusChanged {
        tag: tag.key(),
        status: TagStatus::Revoked,
        by: ctx.accounts.authority.key(),
    });
    Ok(())
}
