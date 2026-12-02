import { AnchorProvider, Idl, Program } from "@coral-xyz/anchor";
import { Connection, PublicKey } from "@solana/web3.js";
import { AnchorWallet } from "@solana/wallet-adapter-react";
import idlJson from "../idl/lab_reserve.json";

export function getConfiguredProgramId(): PublicKey {
  const fromEnv = import.meta.env.VITE_PROGRAM_ID;
  return new PublicKey(fromEnv && fromEnv.trim() ? fromEnv.trim() : idlJson.address);
}

export function getAnchorProgram(connection: Connection, wallet: AnchorWallet): Program<Idl> {
  const provider = new AnchorProvider(connection, wallet, {
    preflightCommitment: "confirmed",
    commitment: "confirmed",
  });
  const programId = getConfiguredProgramId();
  const idlWithAddress = {
    ...idlJson,
    address: programId.toBase58(),
  };
  return new Program(idlWithAddress as Idl, provider);
}
