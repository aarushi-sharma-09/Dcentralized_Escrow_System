async function main() {
  console.log("🚀 Deploying EnhancedFreelancerEscrow with security updates...");

  // Get deployer account
  const [deployer] = await ethers.getSigners();
  console.log("📝 Deploying from account:", deployer.address);
  
  // Get balance
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("💰 Account balance:", ethers.formatEther(balance), "ETH");

  // Get the contract factory
  const EnhancedFreelancerEscrow = await ethers.getContractFactory("EnhancedFreelancerEscrow");
  
  // Deploy the contract
  console.log("⏳ Deploying contract...");
  const escrow = await EnhancedFreelancerEscrow.deploy();
  
  // Wait for deployment to complete
  await escrow.waitForDeployment();
  
  const contractAddress = await escrow.getAddress();
  
  console.log("\n✅ CONTRACT DEPLOYED SUCCESSFULLY!");
  console.log("=" .repeat(60));
  console.log("📍 Contract Address:", contractAddress);
  console.log("🔗 Etherscan:", `https://sepolia.etherscan.io/address/${contractAddress}`);
  console.log("=" .repeat(60));
  console.log("\n📋 NEXT STEPS:");
  console.log("\n1️⃣  Update your frontend App.jsx line 6:");
  console.log(`    CONTRACT_ADDRESS: '${contractAddress}',`);
  console.log("\n2️⃣  Verify contract on Etherscan:");
  console.log(`    npx hardhat verify --network sepolia ${contractAddress}`);
  console.log("\n3️⃣  Test creating a project with the new contract!");
  console.log("=" .repeat(60));
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n❌ DEPLOYMENT FAILED!");
    console.error("Error:", error.message);
    console.error("\nFull error:", error);
    process.exit(1);
  });
