async function main() {
  const contractAddress = "0x612c7A3C98998ba71CC42b3F4e2b360C338A851b";
  
  console.log("🧪 Testing deployed contract at:", contractAddress);
  
  const [signer] = await ethers.getSigners();
  console.log("Testing with account:", signer.address);
  
  const Escrow = await ethers.getContractAt("EnhancedFreelancerEscrow", contractAddress);
  
  // Get contract info
  const projectCount = await Escrow.projectCount();
  console.log("Total projects:", projectCount.toString());
  
  const mediator = await Escrow.platformMediator();
  console.log("Platform Mediator:", mediator);
  
  const balance = await ethers.provider.getBalance(contractAddress);
  console.log("Contract Balance:", ethers.formatEther(balance), "ETH");
  
  console.log("\n✅ Contract is working!");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
