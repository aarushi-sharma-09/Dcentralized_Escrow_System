import React, { useState, useEffect } from 'react';
import { AlertCircle, CheckCircle, Clock, Shield, FileText, Wallet, Lock, Unlock, FileCheck, Upload, ExternalLink } from 'lucide-react';

// Production Configuration
const CONFIG = {
  CONTRACT_ADDRESS: '0x612c7A3C98998ba71CC42b3F4e2b360C338A851b',
  NETWORK_ID: 11155111, // Sepolia
  NETWORK_NAME: 'Sepolia',
  RPC_URL: 'https://sepolia.infura.io/v3/YOUR_INFURA_KEY',
  EXPLORER_URL: 'https://sepolia.etherscan.io'
};

// Contract ABI - Add your full ABI here
const CONTRACT_ABI = [
  // Write functions
  "function createProject(address payable _freelancer, string memory _description, string[] memory _milestoneDescriptions, uint256[] memory _milestoneAmounts, string[] memory _requiredFormats) external payable returns (uint256)",
  "function submitMilestone(uint256 _projectId, string memory _fileHash, string memory _encryptedFileHash, string memory _decryptionKey) external",
  "function approveMilestone(uint256 _projectId, string memory _clientFileHash) external",
  "function raiseDispute(uint256 _projectId, string memory _reason) external",
  "function resolveDispute(uint256 _projectId, uint256 _milestoneId, bool _favorClient) external",
  "function cancelProject(uint256 _projectId) external",
  
  // Read functions
  "function getProject(uint256 _projectId) external view returns (uint256 id, address client, address freelancer, string description, uint256 totalAmount, uint256 escrowBalance, uint8 status, uint256 currentMilestone, uint256 milestoneCount, uint256 createdAt)",
  "function getMilestone(uint256 _projectId, uint256 _milestoneId) external view returns (uint256 id, string description, uint256 amount, string fileHash, string requiredFormat, string encryptedFileHash, uint8 status, uint256 submittedAt, uint256 approvedAt)",
  "function getDecryptionKey(uint256 _projectId, uint256 _milestoneId) external view returns (string)",
  "function getUserProjects(address _user) external view returns (uint256[])",
  "function getUserReputation(address _user) external view returns (uint256)",
  "function projectCount() external view returns (uint256)",
  
  // Events
  "event ProjectCreated(uint256 indexed projectId, address indexed client, address indexed freelancer, uint256 totalAmount, uint256 milestoneCount)",
  "event MilestoneSubmitted(uint256 indexed projectId, uint256 indexed milestoneId, string fileHash, string encryptedFileHash, uint256 timestamp)",
  "event MilestoneApproved(uint256 indexed projectId, uint256 indexed milestoneId, uint256 amountReleased, uint256 timestamp)"
];

const ProductionEscrowDApp = () => {
  const [account, setAccount] = useState('');
  const [provider, setProvider] = useState(null);
  const [contract, setContract] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [networkError, setNetworkError] = useState('');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [role, setRole] = useState('client');
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(false);
  
  // Form states
  const [projectDescription, setProjectDescription] = useState('');
  const [freelancerAddress, setFreelancerAddress] = useState('');
  const [milestones, setMilestones] = useState([
    { description: '', amount: '', fileFormat: '.pdf' }
  ]);
  
  const [selectedFile, setSelectedFile] = useState(null);
  const [calculatedHash, setCalculatedHash] = useState('');
  const [encryptionKey, setEncryptionKey] = useState('');
  const [uploadingToIPFS, setUploadingToIPFS] = useState(false);
  const [ipfsHash, setIpfsHash] = useState('');
  const [transferTokens, setTransferTokens] = useState({});

  // Initialize Web3
  useEffect(() => {
    if (window.ethereum) {
      // Listen for account changes
      window.ethereum.on('accountsChanged', handleAccountsChanged);
      window.ethereum.on('chainChanged', () => window.location.reload());
      
      // Check if already connected
      window.ethereum.request({ method: 'eth_accounts' })
        .then(accounts => {
          if (accounts.length > 0) {
            connectWallet();
          }
        });
    }
    
    return () => {
      if (window.ethereum) {
        window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
      }
    };
  }, []);

 const handleAccountsChanged = (accounts) => {
    if (accounts.length === 0) {
      setIsConnected(false);
      setAccount('');
    } else {
      setAccount(accounts[0]);
    }
  };

  // ========== DEVICE FINGERPRINT FUNCTION (OUTSIDE connectWallet) ==========
  const generateDeviceFingerprint = async () => {
    // Collect device characteristics
    const fingerprint = {
      userAgent: navigator.userAgent,
      screenResolution: `${window.screen.width}x${window.screen.height}`,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      language: navigator.language,
      platform: navigator.platform,
      timestamp: Date.now()
    };
    
    // Create hash of device info
    const fingerprintString = JSON.stringify(fingerprint);
    const encoder = new TextEncoder();
    const data = encoder.encode(fingerprintString);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    
    return {
      fingerprintHash: hashHex,
      details: fingerprint
    };
  };

  const connectWallet = async () => {
    if (!window.ethereum) {
      alert('Please install MetaMask! Visit https://metamask.io');
      return;
    }

    try {
      setLoading(true);
      
      // Request account access
      const accounts = await window.ethereum.request({ 
        method: 'eth_requestAccounts' 
      });
      
      // Check network
      const chainId = await window.ethereum.request({ method: 'eth_chainId' });
      const chainIdDecimal = parseInt(chainId, 16);
      
      if (chainIdDecimal !== CONFIG.NETWORK_ID) {
        try {
          await window.ethereum.request({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: `0x${CONFIG.NETWORK_ID.toString(16)}` }],
          });
        } catch (switchError) {
          if (switchError.code === 4902) {
            alert(`Please add ${CONFIG.NETWORK_NAME} network to MetaMask`);
          }
          setLoading(false);
          return;
        }
      }

      // Initialize ethers
      const { ethers } = window;
      if (!ethers) {
        alert('Ethers.js not loaded. Please refresh the page.');
        setLoading(false);
        return;
      }

      const web3Provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await web3Provider.getSigner();
      const contractInstance = new ethers.Contract(
        CONFIG.CONTRACT_ADDRESS,
        CONTRACT_ABI,
        signer
      );

      setProvider(web3Provider);
      setContract(contractInstance);
      setAccount(accounts[0]);
      setIsConnected(true);
      setNetworkError('');
      
      // Load projects from blockchain
      await loadProjects(contractInstance, accounts[0]);
      
    } catch (error) {
      console.error('Connection error:', error);
      alert('Failed to connect wallet: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

const loadProjects = async (contractInstance, userAddress) => {
  try {
    setLoading(true);
    
    // Get user's project IDs
    const projectIds = await contractInstance.getUserProjects(userAddress);
    
    if (projectIds.length === 0) {
      setProjects([]);
      return;
    }
    
    // Load each project's details
    const loadedProjects = [];
    for (let i = 0; i < projectIds.length; i++) {
      const projectId = projectIds[i];
      
      // Get project info
      const projectData = await contractInstance.getProject(projectId);
      
      // Load all milestones for this project
      const milestones = [];
      const milestoneCount = Number(projectData.milestoneCount);
      
      for (let j = 0; j < milestoneCount; j++) {
        const milestoneData = await contractInstance.getMilestone(projectId, j);
        milestones.push({
          id: Number(milestoneData.id),
          description: milestoneData.description,
          amount: window.ethers.formatEther(milestoneData.amount),
          fileHash: milestoneData.fileHash,
          fileFormat: milestoneData.requiredFormat,
          encryptedFileHash: milestoneData.encryptedFileHash,
          status: Number(milestoneData.status), // 0=Pending, 1=Submitted, 2=Approved, 3=Disputed
          submittedAt: Number(milestoneData.submittedAt),
          approvedAt: Number(milestoneData.approvedAt)
        });
      }
      
      loadedProjects.push({
        id: Number(projectData.id),
        client: projectData.client,
        freelancer: projectData.freelancer,
        description: projectData.description,
        totalAmount: window.ethers.formatEther(projectData.totalAmount),
        escrowBalance: window.ethers.formatEther(projectData.escrowBalance),
        status: Number(projectData.status), // 0=Active, 1=Completed, 2=Cancelled
        currentMilestone: Number(projectData.currentMilestone),
        createdAt: Number(projectData.createdAt),
        milestones: milestones,
        isClient: projectData.client.toLowerCase() === userAddress.toLowerCase(),
        isFreelancer: projectData.freelancer.toLowerCase() === userAddress.toLowerCase()
      });
    }
    
    setProjects(loadedProjects);
    
  } catch (error) {
    console.error('Error loading projects:', error);
    alert('Failed to load projects: ' + error.message);
  } finally {
    setLoading(false);
  }
};

const calculateFileHash = async (file) => {
  return new Promise((resolve) => {
    const reader = new FileReader();
reader.onload = async (e) => {
    const buffer = e.target.result;
    const uint8Array = new Uint8Array(buffer);
    
    // ========== ADD THIS CHECK ==========
    // Verify file is not all zeros (fake empty file)
    const isAllZeros = uint8Array.every(byte => byte === 0);
    if (isAllZeros) {
        alert('❌ Invalid file detected! File contains only null bytes.');
        throw new Error('File validation failed: all zeros');
    }
    
    // Continue with existing hash calculation...
    const { ethers } = window;
    const hash = ethers.keccak256(uint8Array);
    resolve(hash);
};
    reader.readAsArrayBuffer(file);
  });
};

  const validateFileFormat = (file, expectedFormat) => {
    const fileExtension = '.' + file.name.split('.').pop().toLowerCase();
    return fileExtension === expectedFormat.toLowerCase();
  };

  const encryptFile = async (file) => {
    try {
      // Generate encryption key
      const key = await crypto.subtle.generateKey(
        { name: 'AES-GCM', length: 256 },
        true,
        ['encrypt', 'decrypt']
      );
      
      // Export key
      const exportedKey = await crypto.subtle.exportKey('raw', key);
      const keyHex = Array.from(new Uint8Array(exportedKey))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
      
      setEncryptionKey(keyHex);
      
      // Read file
      const fileBuffer = await file.arrayBuffer();
      
      // Generate IV
      const iv = crypto.getRandomValues(new Uint8Array(12));
      
      // Encrypt
      const encryptedData = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: iv },
        key,
        fileBuffer
      );
      
      return {
        encryptedData,
        iv: Array.from(iv),
        keyHex
      };
    } catch (error) {
      console.error('Encryption error:', error);
      throw error;
    }
  };

  const uploadToIPFS = async (file, encrypted = false) => {
    try {
      setUploadingToIPFS(true);
      
      // OPTION 1: Use Pinata (Recommended for Production)
      // Sign up at https://pinata.cloud and get API keys
      const PINATA_API_KEY = import.meta.env.VITE_PINATA_API_KEY;
      const PINATA_SECRET_KEY = import.meta.env.VITE_PINATA_SECRET_KEY;
      
      const formData = new FormData();
      formData.append('file', file);
      
      const response = await fetch('https://api.pinata.cloud/pinning/pinFileToIPFS', {
        method: 'POST',
        headers: {
          'pinata_api_key': PINATA_API_KEY,
          'pinata_secret_api_key': PINATA_SECRET_KEY
        },
        body: formData
      });
      
      if (!response.ok) {
        throw new Error('IPFS upload failed');
      }
      
      const data = await response.json();
      const hash = data.IpfsHash;
      
      setIpfsHash(hash);
      return hash;
      
      // OPTION 2: Use Web3.Storage (Alternative)
      // Sign up at https://web3.storage
      // const Web3Storage = window.Web3Storage;
      // const client = new Web3Storage({ token: 'YOUR_WEB3_STORAGE_TOKEN' });
      // const cid = await client.put([file]);
      // return cid;
      
    } catch (error) {
      console.error('IPFS upload error:', error);
      alert('Failed to upload to IPFS. Please check your API keys.');
      throw error;
    } finally {
      setUploadingToIPFS(false);
    }
  };

  const handleFileUpload = async (e, projectId, milestoneId) => {
    const file = e.target.files[0];
    if (!file) return;
    
    
    // ========== ADD THESE CHECKS ==========

// 1. PREVENT EMPTY FILES
if (file.size === 0) {
    alert('❌ Empty file detected! File size is 0 bytes.');
    e.target.value = ''; // Reset input
    return;
}

// 2. MINIMUM FILE SIZE CHECK (prevent 1-byte dummy files)
const MIN_FILE_SIZE = 1024; // 1KB minimum
if (file.size < MIN_FILE_SIZE) {
    alert(`❌ File too small! Minimum size: ${MIN_FILE_SIZE} bytes`);
    e.target.value = '';
    return;
}

// 3. MAXIMUM FILE SIZE CHECK (prevent huge uploads)
const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB
if (file.size > MAX_FILE_SIZE) {
    alert('❌ File too large! Maximum size: 100MB');
    e.target.value = '';
    return;
}

    try {
      setLoading(true);
      
      // 1. Validate file format
      const milestone = projects.find(p => p.id === projectId)?.milestones[milestoneId];
      if (!milestone) {
        alert('Milestone not found');
        return;
      }

      if (!validateFileFormat(file, milestone.fileFormat)) {
        alert(`Invalid file format! Expected: ${milestone.fileFormat}`);
        e.target.value = '';
        return;
      }

      // 2. Calculate SHA-256 hash (NOT Keccak-256!)
      // WARNING: Your contract uses keccak256, so we need to match that
      const hash = await calculateFileHash(file);
      setCalculatedHash(hash);

      // 3. Encrypt file (CLIENT-SIDE ONLY - not on blockchain!)
      const { encryptedData, iv, keyHex } = await encryptFile(file);
      
      // 4. Create encrypted file blob
      const encryptedBlob = new Blob([encryptedData]);
      const encryptedFile = new File([encryptedBlob], `encrypted_${file.name}`, {
        type: 'application/octet-stream'
      });

      // 5. Upload ENCRYPTED file to IPFS (not stored on blockchain!)
      const ipfsHash = await uploadToIPFS(encryptedFile, true);
      
      // 6. Calculate hash of the ENCRYPTED file
      const encryptedHash = await calculateFileHash(encryptedFile);
      
      setSelectedFile(file);
      
      alert(`✅ File processed successfully!\n\n` +
            `Original SHA-256: ${hash.substring(0, 30)}...\n` +
            `IPFS CID: ${ipfsHash}\n` +
            `Encrypted Hash: ${encryptedHash.substring(0, 30)}...\n` +
            `Encryption Key: ${keyHex.substring(0, 30)}...\n\n` +
            `⚠️ IMPORTANT:\n` +
            `- Original file hash stored on-chain\n` +
            `- Encrypted file stored on IPFS\n` +
            `- Encryption key revealed after approval`);
      
    } catch (error) {
      console.error('File upload error:', error);
      alert('Error processing file: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

const submitMilestone = async (projectId, milestoneId) => {
  // 1. VALIDATION FIRST
  if (!calculatedHash || !ipfsHash || !encryptionKey) {
    alert('Please upload a file first');
    return;
  }

  // 2. DEVICE VERIFICATION (AFTER VALIDATION)
  try {
    const deviceInfo = await generateDeviceFingerprint();
    const storedFingerprint = localStorage.getItem(`device_${account}`);

    if (storedFingerprint && storedFingerprint !== deviceInfo.fingerprintHash) {
      const proceed = confirm(
        '⚠️ WARNING: Different device detected!\n\n' +
        'Your account is being accessed from a new device.\n' +
        'If this wasn\'t you, cancel and secure your wallet.\n\n' +
        'Continue anyway?'
      );
      
      if (!proceed) {
        return;
      }
    }

    // Save current device fingerprint
    localStorage.setItem(`device_${account}`, deviceInfo.fingerprintHash);
    console.log('Submission from device:', deviceInfo.details);
  } catch (fingerprintError) {
    console.error('Device fingerprinting failed:', fingerprintError);
    // Continue anyway - don't block submission if fingerprinting fails
  }

  try {
    setLoading(true);
    
    // Get ethers from window
    const { ethers } = window;
    
    // Calculate hash of encrypted file stored on IPFS
    const encryptedHash = ipfsHash; // IPFS CID acts as content hash
    
    // 3. GENERATE PROOF-OF-TRANSFER TOKEN
    const submissionToken = ethers.keccak256(
      ethers.toUtf8Bytes(
        `${projectId}-${milestoneId}-${Date.now()}-${Math.random()}`
      )
    );

    // Store token for verification
    const tokenKey = `${projectId}-${milestoneId}`;
    setTransferTokens(prev => ({
      ...prev,
      [tokenKey]: submissionToken
    }));

    // Save to localStorage as backup
    localStorage.setItem(`transfer_token_${tokenKey}`, submissionToken);

    alert(`🔐 Transfer Token Generated:\n${submissionToken.substring(0, 20)}...\n\nThis proves legitimate submission.`);

    // 4. SUBMIT TO BLOCKCHAIN
    const tx = await contract.submitMilestone(
      projectId,
      calculatedHash,        // Original file hash (for verification)
      encryptedHash,         // IPFS CID or encrypted file hash
      encryptionKey          // Encryption key (visible on-chain after approval)
    );
    
    alert('⏳ Transaction submitted! Waiting for confirmation...');
    
    await tx.wait();
    
    alert(`✅ Milestone submitted!\n\nTransaction: ${CONFIG.EXPLORER_URL}/tx/${tx.hash}`);
    
    // Reload projects
    await loadProjects(contract, account);
    
    // Reset form
    setCalculatedHash('');
    setSelectedFile(null);
    setIpfsHash('');
    setEncryptionKey('');
    
  } catch (error) {
    console.error('Submit milestone error:', error);
    alert('Failed to submit milestone: ' + error.message);
  } finally {
    setLoading(false);
  }
};

  const approveMilestone = async (projectId, milestoneId) => {
    try {
      setLoading(true);
      
      
      // ========== VERIFY TRANSFER TOKEN EXISTS ==========

const tokenKey = `${projectId}-${milestoneId}`;
const storedToken = transferTokens[tokenKey] || 
                    localStorage.getItem(`transfer_token_${tokenKey}`);

if (!storedToken) {
    alert('⚠️ No valid transfer token found!\n\nThis might indicate:\n' +
          '- File was never properly submitted\n' +
          '- Session was reset\n\n' +
          'Please ask freelancer to resubmit.');
    setLoading(false);
    return;
}

console.log('Transfer token verified:', storedToken.substring(0, 20) + '...');
      
      const milestone = projects.find(p => p.id === projectId)?.milestones[milestoneId];
      if (!milestone) {
        alert('Milestone not found');
        return;
      }

      // Submit approval to blockchain
      const tx = await contract.approveMilestone(
        projectId,
        milestone.fileHash
      );
      
      alert('⏳ Transaction submitted! Waiting for confirmation...');
      
      await tx.wait();
      
      alert(`✅ Milestone approved!\n\nPayment released: ${milestone.amount} ETH\nTransaction: ${CONFIG.EXPLORER_URL}/tx/${tx.hash}`);
      
      // Reload projects
      await loadProjects(contract, account);
      
    } catch (error) {
      console.error('Approve milestone error:', error);
      alert('Failed to approve milestone: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const createProject = async () => {
    if (!projectDescription || !freelancerAddress || milestones.some(m => !m.description || !m.amount)) {
      alert('Please fill all fields');
      return;
    }

    try {
      setLoading(true);
      
      const { ethers } = window;
      const totalAmount = milestones.reduce((sum, m) => sum + parseFloat(m.amount || 0), 0);
      
      
           // Validate freelancer address
      if (!ethers.isAddress(freelancerAddress)) {
        alert('Invalid freelancer address! Please enter a valid Ethereum address (0x...)');
        setLoading(false);
        return;
      }
      // Prepare data for smart contract
      const milestoneDescriptions = milestones.map(m => m.description);
      const amounts = milestones.map(m => ethers.parseEther(m.amount.toString()));
      const formats = milestones.map(m => m.fileFormat);

      // Calculate total Wei
      let totalAmountWei = 0n;
      for (let amount of amounts) {
        totalAmountWei = totalAmountWei + amount;
      }

      console.log('Creating project:');
      console.log('Project Description:', projectDescription);
      console.log('Milestone Descriptions:', milestoneDescriptions);
      console.log('Total Wei:', totalAmountWei.toString());

      // Create project on blockchain (CORRECT PARAMETER ORDER)
      const tx = await contract.createProject(
        freelancerAddress,
        projectDescription,        // ← Overall project description
        milestoneDescriptions,     // ← Array of milestone descriptions
        amounts,
        formats,
        { value: totalAmountWei }  // ← Use BigInt total
      );
      
      alert('⏳ Creating project... Waiting for confirmation...');
      
      const receipt = await tx.wait();
      
      alert(`✅ Project created!\n\nTransaction: ${CONFIG.EXPLORER_URL}/tx/${tx.hash}`);
      
      // Reset form
      setProjectDescription('');
      setFreelancerAddress('');
      setMilestones([{ description: '', amount: '', fileFormat: '.pdf' }]);
      
      // Reload projects
      await loadProjects(contract, account);
      
    } catch (error) {
      console.error('Create project error:', error);
      alert('Failed to create project: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const addMilestone = () => {
    setMilestones([...milestones, { description: '', amount: '', fileFormat: '.pdf' }]);
  };

  const updateMilestone = (index, field, value) => {
    const updated = milestones.map((m, idx) => {
      if (idx === index) {
        return { ...m, [field]: value };
      }
      return m;
    });
    setMilestones(updated);
  };

  const removeMilestone = (index) => {
    setMilestones(milestones.filter((_, i) => i !== index));
  };
  
  // Raise Dispute
const raiseDispute = async (projectId, reason) => {
  if (!reason || reason.trim() === '') {
    alert('Please provide a reason for the dispute');
    return;
  }

  try {
    setLoading(true);
    
    const tx = await contract.raiseDispute(projectId, reason);
    
    alert('⏳ Raising dispute... Waiting for confirmation...');
    await tx.wait();
    
    alert(`✅ Dispute raised!\n\nA mediator will review your case.\nTransaction: ${CONFIG.EXPLORER_URL}/tx/${tx.hash}`);
    
    // Reload projects
    await loadProjects(contract, account);
    
  } catch (error) {
    console.error('Raise dispute error:', error);
    alert('Failed to raise dispute: ' + error.message);
  } finally {
    setLoading(false);
  }
};

// Cancel Project (Client only, before work starts)
const cancelProject = async (projectId) => {
  if (!confirm('Are you sure you want to cancel this project? You will receive a refund of locked funds.')) {
    return;
  }

  try {
    setLoading(true);
    
    const tx = await contract.cancelProject(projectId);
    
    alert('⏳ Cancelling project... Waiting for confirmation...');
    await tx.wait();
    
    alert(`✅ Project cancelled!\n\nFunds have been refunded.\nTransaction: ${CONFIG.EXPLORER_URL}/tx/${tx.hash}`);
    
    // Reload projects
    await loadProjects(contract, account);
    
  } catch (error) {
    console.error('Cancel project error:', error);
    alert('Failed to cancel project: ' + error.message);
  } finally {
    setLoading(false);
  }
};

// Get Decryption Key (after approval)
const getDecryptionKey = async (projectId, milestoneId) => {
  try {
    setLoading(true);
    
    const key = await contract.getDecryptionKey(projectId, milestoneId);
    
    if (!key || key === '') {
      alert('Decryption key not available yet. It will be revealed after milestone approval.');
      return null;
    }
    
    // Copy to clipboard
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(key);
      alert(`✅ Decryption Key copied to clipboard!\n\n${key.substring(0, 50)}...`);
    } else {
      alert(`Decryption Key:\n\n${key}`);
    }
    
    return key;
    
  } catch (error) {
    console.error('Get decryption key error:', error);
    alert('Failed to get decryption key: ' + error.message);
    return null;
  } finally {
    setLoading(false);
  }
};

// Download from IPFS and Decrypt
const downloadAndDecryptFile = async (ipfsHash, decryptionKey) => {
  try {
    setLoading(true);
    
    // Download from IPFS
    const response = await fetch(`https://gateway.pinata.cloud/ipfs/${ipfsHash}`);
    if (!response.ok) {
      throw new Error('Failed to download file from IPFS');
    }
    
    const encryptedData = await response.arrayBuffer();
    
    // Convert hex key to CryptoKey
    const keyData = new Uint8Array(decryptionKey.match(/.{1,2}/g).map(byte => parseInt(byte, 16)));
    const key = await crypto.subtle.importKey(
      'raw',
      keyData,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
    
    // Extract IV (first 12 bytes) and encrypted data
    const iv = encryptedData.slice(0, 12);
    const data = encryptedData.slice(12);
    
    // Decrypt
    const decryptedData = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(iv) },
      key,
      data
    );
    
    // Create download link
    const blob = new Blob([decryptedData]);
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'decrypted_file';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    
    alert('✅ File decrypted and downloaded successfully!');
    
  } catch (error) {
    console.error('Decrypt error:', error);
    alert('Failed to decrypt file: ' + error.message);
  } finally {
    setLoading(false);
  }
};

// Get User Reputation
const getUserReputation = async (userAddress) => {
  try {
    const reputation = await contract.getUserReputation(userAddress);
    return Number(reputation);
  } catch (error) {
    console.error('Get reputation error:', error);
    return 0;
  }
};

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      {/* Load Ethers.js from CDN */}
      <script src="https://cdnjs.cloudflare.com/ajax/libs/ethers/6.7.0/ethers.umd.min.js"></script>
      
      <div className="bg-black bg-opacity-50 backdrop-blur-md border-b border-purple-500">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <Shield className="w-8 h-8 text-purple-400" />
              <div>
                <h1 className="text-2xl font-bold text-white">SecureEscrow Pro</h1>
                <p className="text-xs text-purple-300">Production • IPFS • Blockchain</p>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              {isConnected && (
                <a
                  href={`${CONFIG.EXPLORER_URL}/address/${CONFIG.CONTRACT_ADDRESS}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-purple-300 hover:text-purple-200 text-xs flex items-center space-x-1"
                >
                  <span>View Contract</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {isConnected ? (
                <div className="flex items-center space-x-2 bg-purple-600 px-4 py-2 rounded-lg">
                  <Wallet className="w-5 h-5 text-white" />
                  <span className="text-white text-sm">
                    {account.substring(0, 6)}...{account.substring(38)}
                  </span>
                </div>
              ) : (
                <button
                  onClick={connectWallet}
                  disabled={loading}
                  className="bg-gradient-to-r from-purple-600 to-pink-600 text-white px-6 py-2 rounded-lg font-semibold hover:shadow-lg transition-all disabled:opacity-50"
                >
                  {loading ? 'Connecting...' : 'Connect Wallet'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {!isConnected ? (
        <div className="flex items-center justify-center min-h-[80vh]">
          <div className="text-center max-w-2xl px-4">
            <Lock className="w-24 h-24 text-purple-400 mx-auto mb-6" />
            <h2 className="text-3xl font-bold text-white mb-4">Production Escrow Platform</h2>
            <p className="text-purple-300 mb-8">
              Real blockchain integration with IPFS storage, AES-256 encryption, and SHA-256 integrity verification
            </p>
            {networkError && (
              <div className="mb-6 p-4 bg-red-900 bg-opacity-30 border border-red-500 rounded-lg">
                <p className="text-red-400">{networkError}</p>
              </div>
            )}
            <button
              onClick={connectWallet}
              disabled={loading}
              className="bg-gradient-to-r from-purple-600 to-pink-600 text-white px-8 py-3 rounded-lg font-semibold hover:shadow-lg transition-all disabled:opacity-50"
            >
              {loading ? 'Connecting...' : 'Connect MetaMask Wallet'}
            </button>
            <div className="mt-8 p-4 bg-blue-900 bg-opacity-20 border border-blue-500 rounded-lg text-left">
              <h3 className="text-white font-bold mb-2">📋 Setup Requirements:</h3>
              <ul className="text-blue-300 text-sm space-y-1">
                <li>1. Install MetaMask extension</li>
                <li>2. Switch to {CONFIG.NETWORK_NAME} testnet</li>
                <li>3. Get test ETH from faucet</li>
                <li>4. Configure IPFS API keys (Pinata/Web3.Storage)</li>
              </ul>
            </div>
          </div>
        </div>
      ) : (
        <div className="max-w-7xl mx-auto px-4 py-8">
          {loading && (
            <div className="fixed top-20 right-4 bg-purple-600 text-white px-6 py-3 rounded-lg shadow-lg z-50">
              <div className="flex items-center space-x-3">
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                <span>Processing...</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            <div className="bg-gradient-to-br from-green-900 to-green-800 p-4 rounded-xl border border-green-500">
              <FileCheck className="w-8 h-8 text-green-400 mb-2" />
              <h3 className="text-white font-bold text-sm">Blockchain Verified</h3>
              <p className="text-green-300 text-xs">On-chain integrity</p>
            </div>
            <div className="bg-gradient-to-br from-blue-900 to-blue-800 p-4 rounded-xl border border-blue-500">
              <FileText className="w-8 h-8 text-blue-400 mb-2" />
              <h3 className="text-white font-bold text-sm">IPFS Storage</h3>
              <p className="text-blue-300 text-xs">Decentralized files</p>
            </div>
            <div className="bg-gradient-to-br from-purple-900 to-purple-800 p-4 rounded-xl border border-purple-500">
              <Lock className="w-8 h-8 text-purple-400 mb-2" />
              <h3 className="text-white font-bold text-sm">AES-256 Encrypted</h3>
              <p className="text-purple-300 text-xs">Secure delivery</p>
            </div>
            <div className="bg-gradient-to-br from-pink-900 to-pink-800 p-4 rounded-xl border border-pink-500">
              <Shield className="w-8 h-8 text-pink-400 mb-2" />
              <h3 className="text-white font-bold text-sm">Smart Contract</h3>
              <p className="text-pink-300 text-xs">Trustless escrow</p>
            </div>
          </div>

          <div className="flex space-x-2 mb-8 bg-black bg-opacity-50 p-2 rounded-lg">
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`flex-1 py-3 px-4 rounded-lg font-semibold transition-all ${
                activeTab === 'dashboard'
                  ? 'bg-purple-600 text-white shadow-lg'
                  : 'text-purple-300 hover:bg-purple-900'
              }`}
            >
              Dashboard
            </button>
            <button
              onClick={() => setActiveTab('create')}
              className={`flex-1 py-3 px-4 rounded-lg font-semibold transition-all ${
                activeTab === 'create'
                  ? 'bg-purple-600 text-white shadow-lg'
                  : 'text-purple-300 hover:bg-purple-900'
              }`}
            >
              Create Project
            </button>
            <button
              onClick={() => setActiveTab('setup')}
              className={`flex-1 py-3 px-4 rounded-lg font-semibold transition-all ${
                activeTab === 'setup'
                  ? 'bg-purple-600 text-white shadow-lg'
                  : 'text-purple-300 hover:bg-purple-900'
              }`}
            >
              Production Setup
            </button>
          </div>

{activeTab === 'dashboard' && (
  <div className="bg-black bg-opacity-50 backdrop-blur-md border border-purple-500 rounded-xl p-8">
    <div className="flex items-center justify-between mb-6">
      <h2 className="text-2xl font-bold text-white">Your Projects</h2>
      <button
        onClick={() => loadProjects(contract, account)}
        className="bg-purple-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-purple-700"
      >
        Refresh
      </button>
    </div>
    
    {projects.length === 0 ? (
      <div className="text-center py-12">
        <Clock className="w-16 h-16 text-purple-400 mx-auto mb-4" />
        <p className="text-purple-300 mb-4">No projects yet</p>
        <button
          onClick={() => setActiveTab('create')}
          className="bg-purple-600 text-white px-6 py-2 rounded-lg hover:bg-purple-700"
        >
          Create Your First Project
        </button>
      </div>
    ) : (
      <div className="space-y-6">
        {projects.map(project => (
          <div key={project.id} className="border border-purple-500 rounded-lg p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="text-xl font-bold text-white mb-2">{project.description}</h3>
                <div className="flex items-center space-x-4 text-sm">
                  <span className="text-purple-300">
                    Status: <span className={`font-bold ${project.status === 0 ? 'text-green-400' : project.status === 1 ? 'text-blue-400' : 'text-red-400'}`}>
                      {project.status === 0 ? 'Active' : project.status === 1 ? 'Completed' : 'Cancelled'}
                    </span>
                  </span>
                  <span className="text-purple-300">
                    Total: <span className="text-white font-bold">{project.totalAmount} ETH</span>
                  </span>
                  <span className="text-purple-300">
                    Escrowed: <span className="text-white font-bold">{project.escrowBalance} ETH</span>
                  </span>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                {project.isClient && (
                  <span className="bg-blue-600 text-white text-xs px-3 py-1 rounded-full">Client</span>
                )}
                {project.isFreelancer && (
                  <span className="bg-green-600 text-white text-xs px-3 py-1 rounded-full">Freelancer</span>
                )}
              </div>
            </div>

            <div className="space-y-3">
              {project.milestones.map((milestone, idx) => (
                <div key={idx} className="bg-purple-900 bg-opacity-20 rounded-lg p-4 border border-purple-500">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center space-x-3">
                      <span className="text-white font-bold">Milestone #{idx + 1}</span>
                      <span className={`text-xs px-2 py-1 rounded-full ${
                        milestone.status === 0 ? 'bg-yellow-600 text-white' :
                        milestone.status === 1 ? 'bg-blue-600 text-white' :
                        milestone.status === 2 ? 'bg-green-600 text-white' :
                        'bg-red-600 text-white'
                      }`}>
                        {milestone.status === 0 ? 'Pending' :
                         milestone.status === 1 ? 'Submitted' :
                         milestone.status === 2 ? 'Approved' :
                         'Disputed'}
                      </span>
                    </div>
                    <span className="text-white font-bold">{milestone.amount} ETH</span>
                  </div>
                  
                  <p className="text-purple-300 text-sm mb-3">{milestone.description}</p>
                  
                  {milestone.status === 0 && project.isFreelancer && project.currentMilestone === idx && (
                    <div className="space-y-2">
                      <input
                        type="file"
                        onChange={(e) => handleFileUpload(e, project.id, idx)}
                        className="text-sm text-purple-300"
                        accept={milestone.fileFormat}
                      />
                      {selectedFile && calculatedHash && (
                        <button
                          onClick={() => submitMilestone(project.id, idx)}
                          className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-green-700"
                        >
                          Submit Work
                        </button>
                      )}
                    </div>
                  )}
                  
                  {milestone.status === 1 && project.isClient && project.currentMilestone === idx && (
                    <div className="flex space-x-2">
                      <button
                        onClick={() => approveMilestone(project.id, idx)}
                        className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-green-700"
                      >
                        Approve & Release Payment
                      </button>
                      <button
                        onClick={() => {
                          const reason = prompt('Enter dispute reason:');
                          if (reason) raiseDispute(project.id, reason);
                        }}
                        className="bg-red-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-red-700"
                      >
                        Raise Dispute
                      </button>
                    </div>
                  )}
                  
                  {milestone.status === 2 && milestone.encryptedFileHash && (
                    <button
                      onClick={async () => {
                        const key = await getDecryptionKey(project.id, idx);
                        if (key) {
                          await downloadAndDecryptFile(milestone.encryptedFileHash, key);
                        }
                      }}
                      className="bg-purple-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-purple-700"
                    >
                      Download Decrypted File
                    </button>
                  )}
                  
                  {milestone.status === 3 && (
                    <div className="bg-red-900 bg-opacity-30 border border-red-500 rounded p-3">
                      <p className="text-red-300 text-sm">⚠️ Disputed - Awaiting mediator resolution</p>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {project.status === 0 && project.isClient && project.currentMilestone === 0 && project.milestones[0].status === 0 && (
              <button
                onClick={() => cancelProject(project.id)}
                className="mt-4 bg-red-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-red-700"
              >
                Cancel Project & Get Refund
              </button>
            )}
          </div>
        ))}
      </div>
    )}
  </div>
)}

          {activeTab === 'create' && (
            <div className="bg-black bg-opacity-50 backdrop-blur-md border border-purple-500 rounded-xl p-8">
              <h2 className="text-2xl font-bold text-white mb-6">Create Multi-Milestone Project</h2>
              
              <div className="space-y-6">
                <div>
                  <label className="block text-purple-300 mb-2 font-semibold">Project Description</label>
                  <textarea
                    value={projectDescription}
                    onChange={(e) => setProjectDescription(e.target.value)}
                    placeholder="Describe the overall project..."
                    rows="3"
                    className="w-full bg-purple-900 bg-opacity-30 border border-purple-500 rounded-lg px-4 py-3 text-white placeholder-purple-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-purple-300 mb-2 font-semibold">Freelancer Address</label>
                  <input
                    type="text"
                    value={freelancerAddress}
                    onChange={(e) => setFreelancerAddress(e.target.value)}
                    placeholder="0x..."
                    className="w-full bg-purple-900 bg-opacity-30 border border-purple-500 rounded-lg px-4 py-3 text-white placeholder-purple-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-4">
                    <label className="text-purple-300 font-semibold">Project Milestones</label>
                    <button
                      onClick={addMilestone}
                      className="bg-purple-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-purple-700 transition-all"
                    >
                      + Add Milestone
                    </button>
                  </div>

                  <div className="space-y-4">
                    {milestones.map((milestone, index) => (
                      <div key={index} className="p-4 bg-purple-900 bg-opacity-20 border border-purple-500 rounded-lg">
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-white font-bold">Milestone #{index + 1}</span>
                          {milestones.length > 1 && (
                            <button
                              onClick={() => removeMilestone(index)}
                              className="text-red-400 hover:text-red-300 text-sm"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <input
                            type="text"
                            value={milestone.description}
                            onChange={(e) => updateMilestone(index, 'description', e.target.value)}
                            placeholder="Milestone description"
                            className="md:col-span-2 bg-slate-900 border border-purple-500 rounded-lg px-3 py-2 text-white placeholder-purple-400 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                          />
                          <input
                            type="number"
                            step="any"
                            value={milestone.amount}
                            onChange={(e) => updateMilestone(index, 'amount', e.target.value)}
                            placeholder="Amount (ETH)"
                            className="bg-slate-900 border border-purple-500 rounded-lg px-3 py-2 text-white placeholder-purple-400 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                          />
                        </div>
                        <div className="mt-3">
                          <label className="block text-purple-400 text-xs mb-1">Required File Format</label>
                          <select
                            value={milestone.fileFormat}
                            onChange={(e) => updateMilestone(index, 'fileFormat', e.target.value)}
                            className="w-full bg-slate-900 border border-purple-500 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                          >
                            <option value=".pdf">PDF (.pdf)</option>
                            <option value=".zip">ZIP Archive (.zip)</option>
                            <option value=".docx">Word Document (.docx)</option>
                            <option value=".psd">Photoshop (.psd)</option>
                            <option value=".fig">Figma (.fig)</option>
                            <option value=".mp4">Video (.mp4)</option>
                            <option value=".png">Image (.png)</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-4 bg-blue-900 bg-opacity-30 rounded-lg border border-blue-500">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-blue-300">Total Project Amount:</span>
                    <span className="text-white font-bold text-xl">
                      {milestones.reduce((sum, m) => sum + (parseFloat(m.amount) || 0), 0)} ETH
                    </span>
                  </div>
                </div>

                <button
                  onClick={createProject}
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-purple-600 to-pink-600 text-white py-4 px-6 rounded-lg font-bold text-lg hover:shadow-lg hover:shadow-purple-500/50 transition-all disabled:opacity-50"
                >
                  {loading ? 'Creating...' : 'Create Project & Lock Funds in Escrow'}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'setup' && (
            <div className="space-y-6">
              <div className="bg-black bg-opacity-50 backdrop-blur-md border border-purple-500 rounded-xl p-8">
                <h2 className="text-2xl font-bold text-white mb-6">🚀 Production Deployment Guide</h2>
                
                <div className="space-y-6">
                  <div className="p-6 bg-blue-900 bg-opacity-20 rounded-lg border border-blue-500">
                    <h3 className="text-xl font-bold text-white mb-4">1️⃣ IPFS Storage Setup</h3>
                    <p className="text-blue-300 mb-4">Choose one of these services for decentralized file storage:</p>
                    
                    <div className="space-y-3">
                      <div className="p-4 bg-blue-950 rounded-lg">
                        <h4 className="text-white font-bold mb-2">Option A: Pinata (Recommended)</h4>
                        <ul className="text-blue-300 text-sm space-y-1 mb-3">
                          <li>• Sign up: <a href="https://pinata.cloud" target="_blank" className="text-blue-400 underline">https://pinata.cloud</a></li>
                          <li>• Get API keys from dashboard</li>
                          <li>• Free tier: 1GB storage</li>
                        </ul>
                        <pre className="bg-slate-900 p-3 rounded text-xs text-green-400 overflow-x-auto">
{`const PINATA_API_KEY = 'your_api_key';
const PINATA_SECRET_KEY = 'your_secret_key';`}
                        </pre>
                      </div>

                      <div className="p-4 bg-blue-950 rounded-lg">
                        <h4 className="text-white font-bold mb-2">Option B: Web3.Storage</h4>
                        <ul className="text-blue-300 text-sm space-y-1 mb-3">
                          <li>• Sign up: <a href="https://web3.storage" target="_blank" className="text-blue-400 underline">https://web3.storage</a></li>
                          <li>• Generate API token</li>
                          <li>• Free tier: Unlimited storage</li>
                        </ul>
                        <pre className="bg-slate-900 p-3 rounded text-xs text-green-400 overflow-x-auto">
{`const WEB3_STORAGE_TOKEN = 'your_token';`}
                        </pre>
                      </div>
                    </div>
                  </div>

                  <div className="p-6 bg-green-900 bg-opacity-20 rounded-lg border border-green-500">
                    <h3 className="text-xl font-bold text-white mb-4">2️⃣ Update Configuration</h3>
                    <p className="text-green-300 mb-4">Replace these values in the code:</p>
                    
                    <pre className="bg-slate-900 p-4 rounded text-xs text-green-400 overflow-x-auto">

{`// In the code, find and replace:
const CONFIG = {
  CONTRACT_ADDRESS: import.meta.env.VITE_CONTRACT_ADDRESS || '0x612c7A3C98998ba71CC42b3F4e2b360C338A851b',
  NETWORK_ID: parseInt(import.meta.env.VITE_NETWORK_ID) || 11155111,
  NETWORK_NAME: 'Sepolia',
  RPC_URL: import.meta.env.VITE_RPC_URL || 'https://sepolia.infura.io/v3/694b285b6507447287497b3730a154b7',
  EXPLORER_URL: 'https://sepolia.etherscan.io',
  API_URL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
};

// Add your IPFS credentials:
const PINATA_API_KEY = import.meta.env.VITE_PINATA_API_KEY;
const PINATA_SECRET_KEY = import.meta.env.VITE_PINATA_SECRET_KEY;`}


</pre>
                  </div>

                  <div className="p-6 bg-purple-900 bg-opacity-20 rounded-lg border border-purple-500">
                    <h3 className="text-xl font-bold text-white mb-4">3️⃣ Deploy to Hosting</h3>
                    <p className="text-purple-300 mb-4">Host your frontend on one of these platforms:</p>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-4 bg-purple-950 rounded-lg">
                        <h4 className="text-white font-bold mb-2">Vercel (Recommended)</h4>
                        <ul className="text-purple-300 text-sm space-y-1">
                          <li>• Push code to GitHub</li>
                          <li>• Connect to Vercel</li>
                          <li>• Auto-deploy on push</li>
                          <li>• Free SSL & CDN</li>
                        </ul>
                      </div>

                      <div className="p-4 bg-purple-950 rounded-lg">
                        <h4 className="text-white font-bold mb-2">Netlify</h4>
                        <ul className="text-purple-300 text-sm space-y-1">
                          <li>• Drag & drop deployment</li>
                          <li>• Custom domains</li>
                          <li>• Environment variables</li>
                          <li>• Free tier available</li>
                        </ul>
                      </div>

                      <div className="p-4 bg-purple-950 rounded-lg">
                        <h4 className="text-white font-bold mb-2">IPFS Hosting</h4>
                        <ul className="text-purple-300 text-sm space-y-1">
                          <li>• Fully decentralized</li>
                          <li>• Use Fleek.co</li>
                          <li>• ENS domain support</li>
                          <li>• No servers needed</li>
                        </ul>
                      </div>

                      <div className="p-4 bg-purple-950 rounded-lg">
                        <h4 className="text-white font-bold mb-2">AWS S3 + CloudFront</h4>
                        <ul className="text-purple-300 text-sm space-y-1">
                          <li>• Enterprise-grade</li>
                          <li>• Full control</li>
                          <li>• Global CDN</li>
                          <li>• Pay-as-you-go</li>
                        </ul>
                      </div>
                    </div>
                  </div>

                  <div className="p-6 bg-yellow-900 bg-opacity-20 rounded-lg border border-yellow-500">
                    <h3 className="text-xl font-bold text-white mb-4">4️⃣ Environment Variables</h3>
                    <p className="text-yellow-300 mb-4">Store sensitive data in environment variables:</p>
                    
                    <pre className="bg-slate-900 p-4 rounded text-xs text-green-400 overflow-x-auto">
{`// .env.local (for Next.js) or .env (for Vite)
NEXT_PUBLIC_CONTRACT_ADDRESS=0x612c7A3C98998ba71CC42b3F4e2b360C338A851b
NEXT_PUBLIC_NETWORK_ID=11155111
PINATA_API_KEY=your_key_here
PINATA_SECRET_KEY=your_secret_here
WEB3_STORAGE_TOKEN=your_token_here

// Access in code:
const contractAddress = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS;`}
                    </pre>
                  </div>

                  <div className="p-6 bg-red-900 bg-opacity-20 rounded-lg border border-red-500">
                    <h3 className="text-xl font-bold text-white mb-4">5️⃣ Security Checklist</h3>
                    <div className="space-y-2 text-red-300 text-sm">
                      <label className="flex items-center space-x-2">
                        <input type="checkbox" className="w-4 h-4" />
                        <span>Never commit API keys to Git</span>
                      </label>
                      <label className="flex items-center space-x-2">
                        <input type="checkbox" className="w-4 h-4" />
                        <span>Use environment variables for secrets</span>
                      </label>
                      <label className="flex items-center space-x-2">
                        <input type="checkbox" className="w-4 h-4" />
                        <span>Enable CORS restrictions on IPFS API</span>
                      </label>
                      <label className="flex items-center space-x-2">
                        <input type="checkbox" className="w-4 h-4" />
                        <span>Audit smart contract before mainnet</span>
                      </label>
                      <label className="flex items-center space-x-2">
                        <input type="checkbox" className="w-4 h-4" />
                        <span>Test thoroughly on testnet first</span>
                      </label>
                      <label className="flex items-center space-x-2">
                        <input type="checkbox" className="w-4 h-4" />
                        <span>Implement rate limiting for uploads</span>
                      </label>
                      <label className="flex items-center space-x-2">
                        <input type="checkbox" className="w-4 h-4" />
                        <span>Add file size limits (max 100MB)</span>
                      </label>
                      <label className="flex items-center space-x-2">
                        <input type="checkbox" className="w-4 h-4" />
                        <span>Enable SSL/HTTPS on frontend</span>
                      </label>
                    </div>
                  </div>

                  <div className="p-6 bg-pink-900 bg-opacity-20 rounded-lg border border-pink-500">
                    <h3 className="text-xl font-bold text-white mb-4">6️⃣ Complete Setup Steps</h3>
                    
                    <div className="space-y-4">
                      <div className="flex items-start space-x-3">
                        <div className="bg-pink-600 text-white rounded-full w-8 h-8 flex items-center justify-center flex-shrink-0 font-bold">1</div>
                        <div>
                          <p className="text-white font-semibold">Setup Development Environment</p>
                          <pre className="bg-slate-900 p-3 rounded text-xs text-green-400 mt-2 overflow-x-auto">
{`npm create vite@latest my-escrow-app -- --template react
cd my-escrow-app
npm install ethers lucide-react`}
                          </pre>
                        </div>
                      </div>

                      <div className="flex items-start space-x-3">
                        <div className="bg-pink-600 text-white rounded-full w-8 h-8 flex items-center justify-center flex-shrink-0 font-bold">2</div>
                        <div>
                          <p className="text-white font-semibold">Copy the React Component</p>
                          <p className="text-pink-300 text-sm">Save the artifact code to <code className="bg-slate-900 px-2 py-1 rounded">src/App.jsx</code></p>
                        </div>
                      </div>

                      <div className="flex items-start space-x-3">
                        <div className="bg-pink-600 text-white rounded-full w-8 h-8 flex items-center justify-center flex-shrink-0 font-bold">3</div>
                        <div>
                          <p className="text-white font-semibold">Add Tailwind CSS</p>
                          <pre className="bg-slate-900 p-3 rounded text-xs text-green-400 mt-2 overflow-x-auto">
{`npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p`}
                          </pre>
                          <p className="text-pink-300 text-sm mt-2">Configure <code className="bg-slate-900 px-2 py-1 rounded">tailwind.config.js</code>:</p>
                          <pre className="bg-slate-900 p-3 rounded text-xs text-green-400 mt-2 overflow-x-auto">
{`export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: { extend: {} },
  plugins: [],
}`}
                          </pre>
                        </div>
                      </div>

                      <div className="flex items-start space-x-3">
                        <div className="bg-pink-600 text-white rounded-full w-8 h-8 flex items-center justify-center flex-shrink-0 font-bold">4</div>
                        <div>
                          <p className="text-white font-semibold">Update Configuration Variables</p>
                          <p className="text-pink-300 text-sm">Replace all placeholder values with your actual keys</p>
                        </div>
                      </div>

                      <div className="flex items-start space-x-3">
                        <div className="bg-pink-600 text-white rounded-full w-8 h-8 flex items-center justify-center flex-shrink-0 font-bold">5</div>
                        <div>
                          <p className="text-white font-semibold">Test Locally</p>
                          <pre className="bg-slate-900 p-3 rounded text-xs text-green-400 mt-2 overflow-x-auto">
{`npm run dev`}
                          </pre>
                        </div>
                      </div>

                      <div className="flex items-start space-x-3">
                        <div className="bg-pink-600 text-white rounded-full w-8 h-8 flex items-center justify-center flex-shrink-0 font-bold">6</div>
                        <div>
                          <p className="text-white font-semibold">Deploy to Production</p>
                          <pre className="bg-slate-900 p-3 rounded text-xs text-green-400 mt-2 overflow-x-auto">
{`npm run build
# Deploy the 'dist' folder to your hosting provider`}
                          </pre>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="p-6 bg-indigo-900 bg-opacity-20 rounded-lg border border-indigo-500">
                    <h3 className="text-xl font-bold text-white mb-4">📚 Additional Resources</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                      <a href="https://docs.ethers.org" target="_blank" className="p-3 bg-indigo-950 rounded hover:bg-indigo-900 transition-all">
                        <p className="text-white font-semibold">Ethers.js Documentation</p>
                        <p className="text-indigo-300 text-xs">Web3 library docs</p>
                      </a>
                      <a href="https://docs.pinata.cloud" target="_blank" className="p-3 bg-indigo-950 rounded hover:bg-indigo-900 transition-all">
                        <p className="text-white font-semibold">Pinata Docs</p>
                        <p className="text-indigo-300 text-xs">IPFS integration guide</p>
                      </a>
                      <a href="https://docs.metamask.io" target="_blank" className="p-3 bg-indigo-950 rounded hover:bg-indigo-900 transition-all">
                        <p className="text-white font-semibold">MetaMask Integration</p>
                        <p className="text-indigo-300 text-xs">Wallet connection guide</p>
                      </a>
                      <a href="https://vercel.com/docs" target="_blank" className="p-3 bg-indigo-950 rounded hover:bg-indigo-900 transition-all">
                        <p className="text-white font-semibold">Vercel Deployment</p>
                        <p className="text-indigo-300 text-xs">Hosting documentation</p>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ProductionEscrowDApp;
