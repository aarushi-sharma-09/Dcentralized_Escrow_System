import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("EnhancedFreelancerEscrowModule", (m) => {
  const escrow = m.contract("EnhancedFreelancerEscrow");
  
  return { escrow };
});
