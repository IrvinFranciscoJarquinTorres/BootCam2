import * as anchor from "@coral-xyz/anchor";
import { Idl, Program, AnchorProvider } from "@coral-xyz/anchor";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import BN from "bn.js";
import idlJson from "../idl/lab_reserve.json";
import { deriveRegistryPda, deriveResourcePda, deriveReservationPda } from "./pda";

export type ReservationStatusVariant =
  | { active: Record<string, never> }
  | { completed: Record<string, never> }
  | { cancelled: Record<string, never> };

export class LabReserveClient {
  public readonly program: Program<Idl>;
  public readonly programId: PublicKey;

  constructor(provider: AnchorProvider, programIdOverride?: PublicKey) {
    const idlWithAddress = programIdOverride
      ? { ...idlJson, address: programIdOverride.toBase58() }
      : idlJson;
    this.program = new Program(idlWithAddress as Idl, provider);
    this.programId = this.program.programId;
  }

  getRegistryPda(authority: PublicKey): PublicKey {
    return deriveRegistryPda(authority, this.programId)[0];
  }

  getResourcePda(registry: PublicKey, resourceId: number | BN): PublicKey {
    return deriveResourcePda(registry, resourceId, this.programId)[0];
  }

  getReservationPda(
    resource: PublicKey,
    requester: PublicKey,
    reservationId: number | BN
  ): PublicKey {
    return deriveReservationPda(resource, requester, reservationId, this.programId)[0];
  }

  async initializeRegistry(authority: PublicKey, labName: string): Promise<string> {
    const registry = this.getRegistryPda(authority);
    return this.program.methods
      .initializeRegistry(labName)
      .accountsPartial({
        registry,
        authority,
        systemProgram: SystemProgram.programId,
      })
      .rpc();
  }

  async createResource(
    authority: PublicKey,
    resourceId: number,
    name: string,
    location: string,
    capacity: number
  ): Promise<string> {
    const registry = this.getRegistryPda(authority);
    const resource = this.getResourcePda(registry, resourceId);
    return this.program.methods
      .createResource(new BN(resourceId), name, location, capacity)
      .accountsPartial({
        registry,
        resource,
        authority,
        systemProgram: SystemProgram.programId,
      })
      .rpc();
  }

  async updateResource(
    authority: PublicKey,
    resourcePda: PublicKey,
    name: string,
    location: string,
    capacity: number,
    isAvailable: boolean
  ): Promise<string> {
    const registry = this.getRegistryPda(authority);
    return this.program.methods
      .updateResource(name, location, capacity, isAvailable)
      .accountsPartial({
        registry,
        resource: resourcePda,
        authority,
      })
      .rpc();
  }

  async createReservation(
    registry: PublicKey,
    resource: PublicKey,
    requester: PublicKey,
    reservationId: number,
    timeSlot: string,
    purpose: string
  ): Promise<string> {
    const reservation = this.getReservationPda(resource, requester, reservationId);
    return this.program.methods
      .createReservation(new BN(reservationId), timeSlot, purpose)
      .accountsPartial({
        registry,
        resource,
        reservation,
        requester,
        systemProgram: SystemProgram.programId,
      })
      .rpc();
  }

  async updateReservationStatus(
    registry: PublicKey,
    resource: PublicKey,
    reservation: PublicKey,
    signer: PublicKey,
    status: "completed" | "cancelled"
  ): Promise<string> {
    const variant: ReservationStatusVariant =
      status === "completed" ? { completed: {} } : { cancelled: {} };
    return this.program.methods
      .updateReservationStatus(variant)
      .accountsPartial({
        registry,
        resource,
        reservation,
        signer,
      })
      .rpc();
  }

  async closeReservation(
    registry: PublicKey,
    resource: PublicKey,
    reservation: PublicKey,
    requester: PublicKey,
    signer: PublicKey
  ): Promise<string> {
    return this.program.methods
      .closeReservation()
      .accountsPartial({
        registry,
        resource,
        reservation,
        requester,
        signer,
      })
      .rpc();
  }

  async closeResource(authority: PublicKey, resource: PublicKey): Promise<string> {
    const registry = this.getRegistryPda(authority);
    return this.program.methods
      .closeResource()
      .accountsPartial({
        registry,
        resource,
        authority,
      })
      .rpc();
  }

  async fetchRegistry(authority: PublicKey) {
    const registry = this.getRegistryPda(authority);
    return (this.program.account as any).labRegistry.fetch(registry);
  }

  async fetchAllResources() {
    return (this.program.account as any).resource.all();
  }

  async fetchAllReservations() {
    return (this.program.account as any).reservation.all();
  }
}

export { anchor };
