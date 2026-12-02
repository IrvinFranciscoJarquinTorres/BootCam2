import { PublicKey } from "@solana/web3.js";
import BN from "bn.js";

export function deriveRegistryPda(authority: PublicKey, programId: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("registry"), authority.toBuffer()],
    programId
  )[0];
}

export function deriveResourcePda(
  registry: PublicKey,
  resourceId: number,
  programId: PublicKey
): PublicKey {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from("resource"),
      registry.toBuffer(),
      new BN(resourceId).toArrayLike(Buffer, "le", 8),
    ],
    programId
  )[0];
}

export function deriveReservationPda(
  resource: PublicKey,
  requester: PublicKey,
  reservationId: number,
  programId: PublicKey
): PublicKey {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from("reservation"),
      resource.toBuffer(),
      requester.toBuffer(),
      new BN(reservationId).toArrayLike(Buffer, "le", 8),
    ],
    programId
  )[0];
}
