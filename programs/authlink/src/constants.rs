use anchor_lang::prelude::*;

#[constant]
pub const CONFIG_SEED: &[u8] = b"config";
#[constant]
pub const MANUFACTURER_SEED: &[u8] = b"manufacturer";
#[constant]
pub const TAG_SEED: &[u8] = b"tag";

pub const UID_LEN: usize = 7;
pub const MAX_NAME_LEN: usize = 64;
