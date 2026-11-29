use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::AuthlinkError,
    events::{ManufacturerCreated, ManufacturerStatusChanged},
    state::{Config, Manufacturer},
};

/// Creates the Config. Only the program's upgrade authority can call it, so nobody can
/// front-run the deploy and make themselves admin.
#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(init, payer = admin, space = 8 + Config::INIT_SPACE, seeds = [CONFIG_SEED], bump)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(constraint = program.programdata_address()? == Some(program_data.key()) @ AuthlinkError::Unauthorized)]
    pub program: Program<'info, crate::program::Authlink>,
    #[account(constraint = program_data.upgrade_authority_address == Some(admin.key()) @ AuthlinkError::Unauthorized)]
    pub program_data: Account<'info, ProgramData>,
    pub system_program: Program<'info, System>,
}

pub fn handle_initialize(ctx: Context<Initialize>, verifier: Pubkey) -> Result<()> {
    ctx.accounts.config.set_inner(Config {
        admin: ctx.accounts.admin.key(),
        verifier,
        bump: ctx.bumps.config,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct UpdateConfig<'info> {
    #[account(mut, seeds = [CONFIG_SEED], bump = config.bump, has_one = admin @ AuthlinkError::Unauthorized)]
    pub config: Account<'info, Config>,
    pub admin: Signer<'info>,
}

pub fn handle_update_config(ctx: Context<UpdateConfig>, new_admin: Option<Pubkey>, new_verifier: Option<Pubkey>) -> Result<()> {
    let config = &mut ctx.accounts.config;
    if let Some(admin) = new_admin {
        config.admin = admin;
    }
    if let Some(verifier) = new_verifier {
        config.verifier = verifier;
    }
    Ok(())
}

#[derive(Accounts)]
pub struct CreateManufacturer<'info> {
    #[account(seeds = [CONFIG_SEED], bump = config.bump, has_one = admin @ AuthlinkError::Unauthorized)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub admin: Signer<'info>,
    /// CHECK: any key can be a manufacturer's authority. It only matters that it signs later.
    pub authority: UncheckedAccount<'info>,
    #[account(
        init,
        payer = admin,
        space = 8 + Manufacturer::INIT_SPACE,
        seeds = [MANUFACTURER_SEED, authority.key().as_ref()],
        bump,
    )]
    pub manufacturer: Account<'info, Manufacturer>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_manufacturer(ctx: Context<CreateManufacturer>, name: String) -> Result<()> {
    require!(!name.is_empty() && name.len() <= MAX_NAME_LEN, AuthlinkError::InvalidName);
    let authority = ctx.accounts.authority.key();
    ctx.accounts.manufacturer.set_inner(Manufacturer {
        authority,
        name: name.clone(),
        active: true,
        tag_count: 0,
        created_at: Clock::get()?.unix_timestamp,
        bump: ctx.bumps.manufacturer,
    });
    emit!(ManufacturerCreated {
        manufacturer: ctx.accounts.manufacturer.key(),
        authority,
        name,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct SetManufacturerActive<'info> {
    #[account(seeds = [CONFIG_SEED], bump = config.bump, has_one = admin @ AuthlinkError::Unauthorized)]
    pub config: Account<'info, Config>,
    pub admin: Signer<'info>,
    #[account(mut)]
    pub manufacturer: Account<'info, Manufacturer>,
}

pub fn handle_set_manufacturer_active(ctx: Context<SetManufacturerActive>, active: bool) -> Result<()> {
    let manufacturer = &mut ctx.accounts.manufacturer;
    require!(manufacturer.active != active, AuthlinkError::NoChange);
    manufacturer.active = active;
    emit!(ManufacturerStatusChanged {
        manufacturer: manufacturer.key(),
        active,
    });
    Ok(())
}
