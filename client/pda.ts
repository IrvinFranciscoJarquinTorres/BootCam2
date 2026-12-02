import { PublicKey } from "@solana/web3.js";
import BN from "bn.js";

export function deriveRegistryPda(authority: PublicKey, programId: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("registry"), authority.toBuffer()],
    programId
  );
}

export function deriveResourcePda(
  registry: PublicKey,
  resourceId: number | BN,
  programId: PublicKey
): [PublicKey, number] {
  const idBn = BN.isBN(resourceId) ? resourceId : new BN(resourceId);
  return PublicKey.findProgramAddressSync(
    [Buffer.from("resource"), registry.toBuffer(), idBn.toArrayLike(Buffer, "le", 8)],
    programId
  );
}

export function deriveReservationPda(
  resource: PublicKey,
  requester: PublicKey,
  reservationId: number | BN,
  programId: PublicKey
): [PublicKey, number] {
  const idBn = BN.isBN(reservationId) ? reservationId : new BN(reservationId);
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from("reservation"),
      resource.toBuffer(),
      requester.toBuffer(),
      idBn.toArrayLike(Buffer, "le", 8),
    ],
    programId
  );
}
