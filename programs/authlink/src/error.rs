use anchor_lang::prelude::*;

#[error_code]
pub enum AuthlinkError {
    #[msg("Signer is not allowed to do this")]
    Unauthorized,
    #[msg("Manufacturer name must be 1-64 bytes")]
    InvalidName,
    #[msg("Manufacturer is suspended")]
    ManufacturerSuspended,
    #[msg("Tag is revoked or reported stolen")]
    TagNotActive,
    #[msg("Tag is revoked")]
    TagRevoked,
    #[msg("Tag already has an owner")]
    TagAlreadyClaimed,
    #[msg("Tag has no owner yet")]
    TagNotClaimed,
    #[msg("Tap counter must be higher than the last one used")]
    StaleCounter,
    #[msg("New owner is the current owner")]
    SameOwner,
    #[msg("Tag is already in that state")]
    NoChange,
}
