use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::AuthlinkError,
    events::{TagClaimed, TagStatusChanged, TagTransferred},
    state::{Config, Manufacturer, Tag, TagStatus},
};

/// The first buyer takes ownership. The verifier co-signs only after checking a fresh, genuine
/// tap, so holding the product is the proof. `counter` is that tap's read counter.
#[derive(Accounts)]
pub struct ClaimTag<'info> {
    #[account(seeds = [CONFIG_SEED], bump = config.bump, has_one = verifier @ AuthlinkError::Unauthorized)]
    pub config: Account<'info, Config>,
    pub verifier: Signer<'info>,
    pub owner: Signer<'info>,
    #[account(mut)]
    pub tag: Account<'info, Tag>,
}

pub fn handle_claim_tag(ctx: Context<ClaimTag>, counter: u32) -> Result<()> {
    let tag = &mut ctx.accounts.tag;
    require!(tag.status == TagStatus::Active, AuthlinkError::TagNotActive);
    require!(tag.owner.is_none(), AuthlinkError::TagAlreadyClaimed);
    require!(counter > tag.last_counter, AuthlinkError::StaleCounter);

    let owner = ctx.accounts.owner.key();
    tag.owner = Some(owner);
    tag.last_counter = counter;
    emit!(TagClaimed {
        tag: tag.key(),
        owner,
        counter,
    });
    Ok(())
}

/// Resale: the current owner hands the product to someone else.
#[derive(Accounts)]
pub struct TransferTag<'info> {
    pub owner: Signer<'info>,
    #[account(mut)]
    pub tag: Account<'info, Tag>,
}

pub fn handle_transfer_tag(ctx: Context<TransferTag>, new_owner: Pubkey) -> Result<()> {
    let tag = &mut ctx.accounts.tag;
    let owner = ctx.accounts.owner.key();
    let current = tag.owner.ok_or(AuthlinkError::TagNotClaimed)?;
    require_keys_eq!(current, owner, AuthlinkError::Unauthorized);
    require!(tag.status == TagStatus::Active, AuthlinkError::TagNotActive);
    require_keys_neq!(new_owner, owner, AuthlinkError::SameOwner);

    tag.owner = Some(new_owner);
    tag.transfer_count = tag.transfer_count.checked_add(1).unwrap();
    emit!(TagTransferred {
        tag: tag.key(),
        from: owner,
        to: new_owner,
    });
    Ok(())
}

/// The owner reports it stolen, or found again. Before it's sold, the manufacturer can do this.
#[derive(Accounts)]
pub struct SetStolen<'info> {
    pub signer: Signer<'info>,
    #[account(mut)]
    pub tag: Account<'info, Tag>,
    #[account(address = tag.manufacturer @ AuthlinkError::Unauthorized)]
    pub manufacturer: Account<'info, Manufacturer>,
}

pub fn handle_set_stolen(ctx: Context<SetStolen>, stolen: bool) -> Result<()> {
    let signer = ctx.accounts.signer.key();
    let tag = &mut ctx.accounts.tag;
    let allowed = tag.owner.unwrap_or(ctx.accounts.manufacturer.authority);
    require_keys_eq!(signer, allowed, AuthlinkError::Unauthorized);
    require!(tag.status != TagStatus::Revoked, AuthlinkError::TagRevoked);

    let status = if stolen { TagStatus::Stolen } else { TagStatus::Active };
    require!(tag.status != status, AuthlinkError::NoChange);
    tag.status = status;
    emit!(TagStatusChanged {
        tag: tag.key(),
        status,
        by: signer,
    });
    Ok(())
}
