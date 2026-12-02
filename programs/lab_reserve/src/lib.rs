use anchor_lang::prelude::*;

declare_id!("HasiF6n8fww4ugPFbwL2b4wxX6ehYjnztsJjyaceNEb8");

const MAX_LAB_NAME_LEN: usize = 64;
const MAX_RESOURCE_NAME_LEN: usize = 64;
const MAX_LOCATION_LEN: usize = 64;
const MAX_TIME_SLOT_LEN: usize = 48;
const MAX_PURPOSE_LEN: usize = 120;

#[program]
pub mod lab_reserve {
    use super::*;

    pub fn initialize_registry(
        ctx: Context<InitializeRegistry>,
        lab_name: String,
    ) -> Result<()> {
        require!(!lab_name.trim().is_empty(), LabReserveError::EmptyField);
        require!(lab_name.len() <= MAX_LAB_NAME_LEN, LabReserveError::FieldTooLong);

        let registry = &mut ctx.accounts.registry;
        registry.authority = ctx.accounts.authority.key();
        registry.lab_name = lab_name;
        registry.total_resources = 0;
        registry.total_reservations = 0;
        registry.bump = ctx.bumps.registry;
        Ok(())
    }

    pub fn create_resource(
        ctx: Context<CreateResource>,
        resource_id: u64,
        name: String,
        location: String,
        capacity: u16,
    ) -> Result<()> {
        require!(!name.trim().is_empty(), LabReserveError::EmptyField);
        require!(!location.trim().is_empty(), LabReserveError::EmptyField);
        require!(name.len() <= MAX_RESOURCE_NAME_LEN, LabReserveError::FieldTooLong);
        require!(location.len() <= MAX_LOCATION_LEN, LabReserveError::FieldTooLong);
        require!(capacity > 0, LabReserveError::InvalidCapacity);

        let registry = &mut ctx.accounts.registry;
        let resource = &mut ctx.accounts.resource;

        resource.registry = registry.key();
        resource.authority = ctx.accounts.authority.key();
        resource.resource_id = resource_id;
        resource.name = name;
        resource.location = location;
        resource.capacity = capacity;
        resource.is_available = true;
        resource.active_reservations = 0;
        resource.bump = ctx.bumps.resource;

        registry.total_resources = registry
            .total_resources
            .checked_add(1)
            .ok_or(LabReserveError::NumericOverflow)?;
        Ok(())
    }

    pub fn update_resource(
        ctx: Context<UpdateResource>,
        name: String,
        location: String,
        capacity: u16,
        is_available: bool,
    ) -> Result<()> {
        require!(!name.trim().is_empty(), LabReserveError::EmptyField);
        require!(!location.trim().is_empty(), LabReserveError::EmptyField);
        require!(name.len() <= MAX_RESOURCE_NAME_LEN, LabReserveError::FieldTooLong);
        require!(location.len() <= MAX_LOCATION_LEN, LabReserveError::FieldTooLong);
        require!(capacity > 0, LabReserveError::InvalidCapacity);

        let resource = &mut ctx.accounts.resource;
        resource.name = name;
        resource.location = location;
        resource.capacity = capacity;
        resource.is_available = is_available;
        Ok(())
    }

    pub fn create_reservation(
        ctx: Context<CreateReservation>,
        reservation_id: u64,
        time_slot: String,
        purpose: String,
    ) -> Result<()> {
        require!(!time_slot.trim().is_empty(), LabReserveError::EmptyField);
        require!(!purpose.trim().is_empty(), LabReserveError::EmptyField);
        require!(time_slot.len() <= MAX_TIME_SLOT_LEN, LabReserveError::FieldTooLong);
        require!(purpose.len() <= MAX_PURPOSE_LEN, LabReserveError::FieldTooLong);

        let registry = &mut ctx.accounts.registry;
        let resource = &mut ctx.accounts.resource;
        let reservation = &mut ctx.accounts.reservation;

        require!(resource.is_available, LabReserveError::ResourceNotAvailable);

        reservation.registry = registry.key();
        reservation.resource = resource.key();
        reservation.requester = ctx.accounts.requester.key();
        reservation.reservation_id = reservation_id;
        reservation.time_slot = time_slot;
        reservation.purpose = purpose;
        reservation.status = ReservationStatus::Active;
        reservation.created_at = Clock::get()?.unix_timestamp;
        reservation.bump = ctx.bumps.reservation;

        resource.active_reservations = resource
            .active_reservations
            .checked_add(1)
            .ok_or(LabReserveError::NumericOverflow)?;

        registry.total_reservations = registry
            .total_reservations
            .checked_add(1)
            .ok_or(LabReserveError::NumericOverflow)?;

        Ok(())
    }

    pub fn update_reservation_status(
        ctx: Context<UpdateReservationStatus>,
        new_status: ReservationStatus,
    ) -> Result<()> {
        let registry = &ctx.accounts.registry;
        let resource = &mut ctx.accounts.resource;
        let reservation = &mut ctx.accounts.reservation;
        let signer_key = ctx.accounts.signer.key();

        require!(
            signer_key == reservation.requester || signer_key == registry.authority,
            LabReserveError::UnauthorizedAccess
        );
        require!(
            reservation.status == ReservationStatus::Active,
            LabReserveError::ReservationAlreadyFinalized
        );
        require!(
            new_status != ReservationStatus::Active,
            LabReserveError::InvalidStatusTransition
        );

        reservation.status = new_status;
        resource.active_reservations = resource
            .active_reservations
            .checked_sub(1)
            .ok_or(LabReserveError::NumericUnderflow)?;

        Ok(())
    }

    pub fn close_reservation(ctx: Context<CloseReservation>) -> Result<()> {
        let registry = &ctx.accounts.registry;
        let reservation = &ctx.accounts.reservation;
        let signer_key = ctx.accounts.signer.key();

        require!(
            signer_key == reservation.requester || signer_key == registry.authority,
            LabReserveError::UnauthorizedAccess
        );
        require!(
            reservation.status != ReservationStatus::Active,
            LabReserveError::ReservationStillActive
        );

        Ok(())
    }

    pub fn close_resource(ctx: Context<CloseResource>) -> Result<()> {
        let registry = &mut ctx.accounts.registry;
        let resource = &ctx.accounts.resource;

        require!(
            resource.active_reservations == 0,
            LabReserveError::ResourceHasActiveReservations
        );

        registry.total_resources = registry
            .total_resources
            .checked_sub(1)
            .ok_or(LabReserveError::NumericUnderflow)?;

        Ok(())
    }
}

#[derive(Accounts)]
pub struct InitializeRegistry<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + LabRegistry::INIT_SPACE,
        seeds = [b"registry", authority.key().as_ref()],
        bump
    )]
    pub registry: Account<'info, LabRegistry>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(resource_id: u64)]
pub struct CreateResource<'info> {
    #[account(
        mut,
        seeds = [b"registry", registry.authority.as_ref()],
        bump = registry.bump,
        has_one = authority @ LabReserveError::UnauthorizedAccess
    )]
    pub registry: Account<'info, LabRegistry>,
    #[account(
        init,
        payer = authority,
        space = 8 + Resource::INIT_SPACE,
        seeds = [b"resource", registry.key().as_ref(), &resource_id.to_le_bytes()],
        bump
    )]
    pub resource: Account<'info, Resource>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateResource<'info> {
    #[account(
        seeds = [b"registry", registry.authority.as_ref()],
        bump = registry.bump,
        has_one = authority @ LabReserveError::UnauthorizedAccess
    )]
    pub registry: Account<'info, LabRegistry>,
    #[account(
        mut,
        seeds = [b"resource", registry.key().as_ref(), &resource.resource_id.to_le_bytes()],
        bump = resource.bump,
        has_one = registry @ LabReserveError::InvalidRegistry,
        has_one = authority @ LabReserveError::UnauthorizedAccess
    )]
    pub resource: Account<'info, Resource>,
    pub authority: Signer<'info>,
}

#[derive(Accounts)]
#[instruction(reservation_id: u64)]
pub struct CreateReservation<'info> {
    #[account(
        mut,
        seeds = [b"registry", registry.authority.as_ref()],
        bump = registry.bump
    )]
    pub registry: Account<'info, LabRegistry>,
    #[account(
        mut,
        seeds = [b"resource", registry.key().as_ref(), &resource.resource_id.to_le_bytes()],
        bump = resource.bump,
        has_one = registry @ LabReserveError::InvalidRegistry
    )]
    pub resource: Account<'info, Resource>,
    #[account(
        init,
        payer = requester,
        space = 8 + Reservation::INIT_SPACE,
        seeds = [
            b"reservation",
            resource.key().as_ref(),
            requester.key().as_ref(),
            &reservation_id.to_le_bytes()
        ],
        bump
    )]
    pub reservation: Account<'info, Reservation>,
    #[account(mut)]
    pub requester: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateReservationStatus<'info> {
    #[account(
        seeds = [b"registry", registry.authority.as_ref()],
        bump = registry.bump
    )]
    pub registry: Account<'info, LabRegistry>,
    #[account(
        mut,
        seeds = [b"resource", registry.key().as_ref(), &resource.resource_id.to_le_bytes()],
        bump = resource.bump,
        has_one = registry @ LabReserveError::InvalidRegistry
    )]
    pub resource: Account<'info, Resource>,
    #[account(
        mut,
        seeds = [
            b"reservation",
            resource.key().as_ref(),
            reservation.requester.as_ref(),
            &reservation.reservation_id.to_le_bytes()
        ],
        bump = reservation.bump,
        has_one = registry @ LabReserveError::InvalidRegistry,
        has_one = resource @ LabReserveError::InvalidResource
    )]
    pub reservation: Account<'info, Reservation>,
    pub signer: Signer<'info>,
}

#[derive(Accounts)]
pub struct CloseReservation<'info> {
    #[account(
        seeds = [b"registry", registry.authority.as_ref()],
        bump = registry.bump
    )]
    pub registry: Account<'info, LabRegistry>,
    #[account(
        seeds = [b"resource", registry.key().as_ref(), &resource.resource_id.to_le_bytes()],
        bump = resource.bump,
        has_one = registry @ LabReserveError::InvalidRegistry
    )]
    pub resource: Account<'info, Resource>,
    #[account(
        mut,
        close = requester,
        seeds = [
            b"reservation",
            resource.key().as_ref(),
            requester.key().as_ref(),
            &reservation.reservation_id.to_le_bytes()
        ],
        bump = reservation.bump,
        has_one = registry @ LabReserveError::InvalidRegistry,
        has_one = resource @ LabReserveError::InvalidResource,
        has_one = requester @ LabReserveError::UnauthorizedAccess
    )]
    pub reservation: Account<'info, Reservation>,
    #[account(mut)]
    pub requester: SystemAccount<'info>,
    pub signer: Signer<'info>,
}

#[derive(Accounts)]
pub struct CloseResource<'info> {
    #[account(
        mut,
        seeds = [b"registry", registry.authority.as_ref()],
        bump = registry.bump,
        has_one = authority @ LabReserveError::UnauthorizedAccess
    )]
    pub registry: Account<'info, LabRegistry>,
    #[account(
        mut,
        close = authority,
        seeds = [b"resource", registry.key().as_ref(), &resource.resource_id.to_le_bytes()],
        bump = resource.bump,
        has_one = registry @ LabReserveError::InvalidRegistry,
        has_one = authority @ LabReserveError::UnauthorizedAccess
    )]
    pub resource: Account<'info, Resource>,
    #[account(mut)]
    pub authority: Signer<'info>,
}

#[account]
#[derive(InitSpace)]
pub struct LabRegistry {
    pub authority: Pubkey,
    #[max_len(64)]
    pub lab_name: String,
    pub total_resources: u64,
    pub total_reservations: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Resource {
    pub registry: Pubkey,
    pub authority: Pubkey,
    pub resource_id: u64,
    #[max_len(64)]
    pub name: String,
    #[max_len(64)]
    pub location: String,
    pub capacity: u16,
    pub is_available: bool,
    pub active_reservations: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Reservation {
    pub registry: Pubkey,
    pub resource: Pubkey,
    pub requester: Pubkey,
    pub reservation_id: u64,
    #[max_len(48)]
    pub time_slot: String,
    #[max_len(120)]
    pub purpose: String,
    pub status: ReservationStatus,
    pub created_at: i64,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum ReservationStatus {
    Active,
    Completed,
    Cancelled,
}

#[error_code]
pub enum LabReserveError {
    #[msg("El campo obligatorio no puede estar vacio.")]
    EmptyField,
    #[msg("El campo excede la longitud maxima permitida.")]
    FieldTooLong,
    #[msg("La capacidad del recurso debe ser mayor a cero.")]
    InvalidCapacity,
    #[msg("No tienes permisos para ejecutar esta operacion.")]
    UnauthorizedAccess,
    #[msg("El recurso seleccionado no pertenece al registro indicado.")]
    InvalidRegistry,
    #[msg("La reserva no pertenece al recurso indicado.")]
    InvalidResource,
    #[msg("El recurso no se encuentra disponible para reservar.")]
    ResourceNotAvailable,
    #[msg("La reserva ya fue finalizada previamente.")]
    ReservationAlreadyFinalized,
    #[msg("Transicion de estado invalida para la reserva.")]
    InvalidStatusTransition,
    #[msg("No se puede cerrar una reserva que continua activa.")]
    ReservationStillActive,
    #[msg("No se puede dar de baja un recurso con reservas activas.")]
    ResourceHasActiveReservations,
    #[msg("Desbordamiento numerico al actualizar contadores.")]
    NumericOverflow,
    #[msg("Subdesbordamiento numerico al actualizar contadores.")]
    NumericUnderflow,
}
