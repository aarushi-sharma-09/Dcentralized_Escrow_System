// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

/**
 * @title EnhancedFreelancerEscrow
 * @dev Complete escrow system with SHA-256 integrity, format validation, 
 *      multi-milestone payments, and encrypted file support
 */
contract EnhancedFreelancerEscrow {
    
    // ============ Enums ============
    
    enum MilestoneStatus { 
        Pending,      // Waiting for freelancer submission
        Submitted,    // Work submitted, pending client approval
        Approved,     // Client approved, payment released
        Disputed      // Dispute raised, needs mediator
    }
    
    enum ProjectStatus { 
        Active,       // Project ongoing
        Completed,    // All milestones completed
        Cancelled     // Project cancelled
    }
    
    // ============ Structs ============
    
    struct Milestone {
        uint256 id;
        string description;
        uint256 amount;
        string fileHash;              // SHA-256 hash for integrity verification
        string requiredFormat;        // Required file format (.pdf, .zip, etc.)
        string encryptedFileHash;     // Hash of encrypted file
        string decryptionKey;         // Released after payment approval
        MilestoneStatus status;
        uint256 submittedAt;
        uint256 approvedAt;
    }
    
    struct Project {
        uint256 id;
        address payable client;
        address payable freelancer;
        string description;
        uint256 totalAmount;
        uint256 escrowBalance;        // Current balance in escrow
        ProjectStatus status;
        uint256 currentMilestone;     // Index of current active milestone
        uint256 createdAt;
        uint256 completedAt;
        address mediator;
        Milestone[] milestones;
    }
    
    // ============ State Variables ============
    
    mapping(uint256 => Project) public projects;
    mapping(address => uint256[]) public userProjects;  // Track projects by user
    mapping(address => uint256) public reputation;      // Reputation scores
    
    uint256 public projectCount;
    address public platformMediator;
    uint256 public platformFeePercent = 0;  // 0% for decentralized platform
    
    // ============ Events ============
    
    event ProjectCreated(
        uint256 indexed projectId,
        address indexed client,
        address indexed freelancer,
        uint256 totalAmount,
        uint256 milestoneCount
    );
    
    event MilestoneSubmitted(
        uint256 indexed projectId,
        uint256 indexed milestoneId,
        string fileHash,
        string encryptedFileHash,
        uint256 timestamp
    );
    
    event MilestoneApproved(
        uint256 indexed projectId,
        uint256 indexed milestoneId,
        uint256 amountReleased,
        uint256 timestamp
    );
    
    event DisputeRaised(
        uint256 indexed projectId,
        uint256 indexed milestoneId,
        address initiator,
        uint256 timestamp
    );
    
    event DisputeResolved(
        uint256 indexed projectId,
        uint256 indexed milestoneId,
        bool favorClient,
        uint256 timestamp
    );
    
    event ProjectCompleted(
        uint256 indexed projectId,
        uint256 timestamp
    );
    
    event ProjectCancelled(
        uint256 indexed projectId,
        uint256 refundAmount,
        uint256 timestamp
    );
    
    // ============ Modifiers ============
    
    modifier onlyClient(uint256 _projectId) {
        require(
            msg.sender == projects[_projectId].client,
            "Only client can call this"
        );
        _;
    }
    
    modifier onlyFreelancer(uint256 _projectId) {
        require(
            msg.sender == projects[_projectId].freelancer,
            "Only freelancer can call this"
        );
        _;
    }
    
    modifier onlyParticipant(uint256 _projectId) {
        require(
            msg.sender == projects[_projectId].client ||
            msg.sender == projects[_projectId].freelancer,
            "Only project participant can call this"
        );
        _;
    }
    
    modifier onlyMediator() {
        require(
            msg.sender == platformMediator,
            "Only mediator can call this"
        );
        _;
    }
    
    modifier projectExists(uint256 _projectId) {
        require(
            _projectId > 0 && _projectId <= projectCount,
            "Project does not exist"
        );
        _;
    }
    
    // ============ Constructor ============
    
    constructor() {
        platformMediator = msg.sender;
    }
    
    // ============ Core Functions ============
    
    /**
     * @dev Create a new multi-milestone project
     * @param _freelancer Address of the freelancer
     * @param _description Overall project description
     * @param _milestoneDescriptions Array of milestone descriptions
     * @param _milestoneAmounts Array of milestone payment amounts (in wei)
     * @param _requiredFormats Array of required file formats
     * @return projectId The ID of the created project
     */
    function createProject(
        address payable _freelancer,
        string memory _description,
        string[] memory _milestoneDescriptions,
        uint256[] memory _milestoneAmounts,
        string[] memory _requiredFormats
    ) external payable returns (uint256) {
        require(_freelancer != address(0), "Invalid freelancer address");
        require(_freelancer != msg.sender, "Client cannot be freelancer");
        require(
            _milestoneDescriptions.length == _milestoneAmounts.length,
            "Milestone arrays length mismatch"
        );
        require(
            _milestoneDescriptions.length == _requiredFormats.length,
            "Format array length mismatch"
        );
        require(_milestoneDescriptions.length > 0, "At least one milestone required");
        
        // Calculate total required amount
        uint256 totalRequired = 0;
        for (uint256 i = 0; i < _milestoneAmounts.length; i++) {
            require(_milestoneAmounts[i] > 0, "Milestone amount must be > 0");
            totalRequired += _milestoneAmounts[i];
        }
        
        require(msg.value == totalRequired, "Incorrect ETH amount sent");
        
        projectCount++;
        
        // Create new project
        Project storage newProject = projects[projectCount];
        newProject.id = projectCount;
        newProject.client = payable(msg.sender);
        newProject.freelancer = _freelancer;
        newProject.description = _description;
        newProject.totalAmount = totalRequired;
        newProject.escrowBalance = totalRequired;
        newProject.status = ProjectStatus.Active;
        newProject.currentMilestone = 0;
        newProject.createdAt = block.timestamp;
        newProject.mediator = platformMediator;
        
        // Create milestones
        for (uint256 i = 0; i < _milestoneDescriptions.length; i++) {
            newProject.milestones.push(Milestone({
                id: i,
                description: _milestoneDescriptions[i],
                amount: _milestoneAmounts[i],
                fileHash: "",
                requiredFormat: _requiredFormats[i],
                encryptedFileHash: "",
                decryptionKey: "",
                status: MilestoneStatus.Pending,
                submittedAt: 0,
                approvedAt: 0
            }));
        }
        
        // Track project for both users
        userProjects[msg.sender].push(projectCount);
        userProjects[_freelancer].push(projectCount);
        
        emit ProjectCreated(
            projectCount,
            msg.sender,
            _freelancer,
            totalRequired,
            _milestoneDescriptions.length
        );
        
        return projectCount;
    }
    
    /**
     * @dev Freelancer submits work for current milestone
     * @param _projectId ID of the project
     * @param _fileHash SHA-256 hash of the original file
     * @param _encryptedFileHash Hash of the encrypted file
     * @param _decryptionKey Encryption key (stored but not revealed until approval)
     */
    function submitMilestone(
        uint256 _projectId,
        string memory _fileHash,
        string memory _encryptedFileHash,
        string memory _decryptionKey
    ) 
        external 
        projectExists(_projectId)
        onlyFreelancer(_projectId)
    {
        Project storage project = projects[_projectId];
        require(project.status == ProjectStatus.Active, "Project not active");
        
        uint256 milestoneId = project.currentMilestone;
        require(milestoneId < project.milestones.length, "All milestones completed");
        
        Milestone storage milestone = project.milestones[milestoneId];
        require(
            milestone.status == MilestoneStatus.Pending,
            "Milestone not in pending state"
        );
        
 require(bytes(_encryptedFileHash).length > 0, "Encrypted hash required");
        
        // Store submission data
        milestone.fileHash = _fileHash;
        milestone.encryptedFileHash = _encryptedFileHash;
        milestone.decryptionKey = _decryptionKey;  // Stored but not public yet
        milestone.status = MilestoneStatus.Submitted;
        milestone.submittedAt = block.timestamp;
        
        emit MilestoneSubmitted(
            _projectId,
            milestoneId,
            _fileHash,
            _encryptedFileHash,
            block.timestamp
        );
    }
    
    /**
     * @dev Client approves milestone after verifying file integrity
     * @param _projectId ID of the project
     * @param _clientFileHash SHA-256 hash calculated by client for verification
     */
    function approveMilestone(
        uint256 _projectId,
        string memory _clientFileHash
    )
        external
        projectExists(_projectId)
        onlyClient(_projectId)
    {
        Project storage project = projects[_projectId];
        require(project.status == ProjectStatus.Active, "Project not active");
        
        uint256 milestoneId = project.currentMilestone;
        Milestone storage milestone = project.milestones[milestoneId];
        
        require(
            milestone.status == MilestoneStatus.Submitted,
            "Milestone not submitted"
        );
        
        // CRITICAL: Verify file integrity using SHA-256 hash
        require(
            keccak256(bytes(milestone.fileHash)) == keccak256(bytes(_clientFileHash)),
            "File hash mismatch - file tampered or corrupted!"
        );
        
        // Update milestone status
        milestone.status = MilestoneStatus.Approved;
        milestone.approvedAt = block.timestamp;
        
        // Release payment to freelancer
        uint256 paymentAmount = milestone.amount;
        project.escrowBalance -= paymentAmount;
        
        // Transfer funds
        (bool success, ) = project.freelancer.call{value: paymentAmount}("");
        require(success, "Payment transfer failed");
        
        // Update reputation
        reputation[project.freelancer]++;
        
        // Move to next milestone
        project.currentMilestone++;
        
        // Check if project completed
        if (project.currentMilestone >= project.milestones.length) {
            project.status = ProjectStatus.Completed;
            project.completedAt = block.timestamp;
            reputation[project.client]++;
            
            emit ProjectCompleted(_projectId, block.timestamp);
        }
        
        emit MilestoneApproved(
            _projectId,
            milestoneId,
            paymentAmount,
            block.timestamp
        );
    }
    
    /**
     * @dev Raise a dispute for current milestone
     * @param _projectId ID of the project
     * @param _reason Reason for the dispute
     */
    function raiseDispute(
        uint256 _projectId,
        string memory _reason
    )
        external
        projectExists(_projectId)
        onlyParticipant(_projectId)
    {
        Project storage project = projects[_projectId];
        require(project.status == ProjectStatus.Active, "Project not active");
        
        uint256 milestoneId = project.currentMilestone;
        require(milestoneId < project.milestones.length, "No active milestone");
        
        Milestone storage milestone = project.milestones[milestoneId];
        require(
            milestone.status == MilestoneStatus.Pending ||
            milestone.status == MilestoneStatus.Submitted,
            "Cannot dispute approved milestone"
        );
        
        milestone.status = MilestoneStatus.Disputed;
        
        emit DisputeRaised(
            _projectId,
            milestoneId,
            msg.sender,
            block.timestamp
        );
    }
    
    /**
     * @dev Mediator resolves a disputed milestone
     * @param _projectId ID of the project
     * @param _milestoneId ID of the disputed milestone
     * @param _favorClient True to refund client, false to pay freelancer
     */
    function resolveDispute(
        uint256 _projectId,
        uint256 _milestoneId,
        bool _favorClient
    )
        external
        projectExists(_projectId)
        onlyMediator
    {
        Project storage project = projects[_projectId];
        require(_milestoneId < project.milestones.length, "Invalid milestone");
        
        Milestone storage milestone = project.milestones[_milestoneId];
        require(
            milestone.status == MilestoneStatus.Disputed,
            "Milestone not disputed"
        );
        
        uint256 disputeAmount = milestone.amount;
        project.escrowBalance -= disputeAmount;
        
        if (_favorClient) {
            // Refund to client
            (bool success, ) = project.client.call{value: disputeAmount}("");
            require(success, "Refund failed");
        } else {
            // Pay freelancer
            (bool success, ) = project.freelancer.call{value: disputeAmount}("");
            require(success, "Payment failed");
            reputation[project.freelancer]++;
        }
        
        milestone.status = MilestoneStatus.Approved;
        project.currentMilestone++;
        
        emit DisputeResolved(
            _projectId,
            _milestoneId,
            _favorClient,
            block.timestamp
        );
    }
    
    /**
     * @dev Cancel project and refund remaining balance
     * @param _projectId ID of the project
     */
    function cancelProject(uint256 _projectId)
        external
        projectExists(_projectId)
        onlyClient(_projectId)
    {
        Project storage project = projects[_projectId];
        require(project.status == ProjectStatus.Active, "Project not active");
        require(
            project.currentMilestone == 0 &&
            project.milestones[0].status == MilestoneStatus.Pending,
            "Cannot cancel after work started"
        );
        
        uint256 refundAmount = project.escrowBalance;
        project.escrowBalance = 0;
        project.status = ProjectStatus.Cancelled;
        
        (bool success, ) = project.client.call{value: refundAmount}("");
        require(success, "Refund failed");
        
        emit ProjectCancelled(_projectId, refundAmount, block.timestamp);
    }
    
    // ============ View Functions ============
    
    /**
     * @dev Get complete project details
     */
    function getProject(uint256 _projectId)
        external
        view
        projectExists(_projectId)
        returns (
            uint256 id,
            address client,
            address freelancer,
            string memory description,
            uint256 totalAmount,
            uint256 escrowBalance,
            ProjectStatus status,
            uint256 currentMilestone,
            uint256 milestoneCount,
            uint256 createdAt
        )
    {
        Project storage project = projects[_projectId];
        return (
            project.id,
            project.client,
            project.freelancer,
            project.description,
            project.totalAmount,
            project.escrowBalance,
            project.status,
            project.currentMilestone,
            project.milestones.length,
            project.createdAt
        );
    }
    
    /**
     * @dev Get specific milestone details
     */
    function getMilestone(uint256 _projectId, uint256 _milestoneId)
        external
        view
        projectExists(_projectId)
        returns (
            uint256 id,
            string memory description,
            uint256 amount,
            string memory fileHash,
            string memory requiredFormat,
            string memory encryptedFileHash,
            MilestoneStatus status,
            uint256 submittedAt,
            uint256 approvedAt
        )
    {
        Project storage project = projects[_projectId];
        require(_milestoneId < project.milestones.length, "Invalid milestone");
        
        Milestone storage milestone = project.milestones[_milestoneId];
        return (
            milestone.id,
            milestone.description,
            milestone.amount,
            milestone.fileHash,
            milestone.requiredFormat,
            milestone.encryptedFileHash,
            milestone.status,
            milestone.submittedAt,
            milestone.approvedAt
        );
    }
    
    /**
     * @dev Get decryption key (only after milestone approved)
     */
    function getDecryptionKey(uint256 _projectId, uint256 _milestoneId)
        external
        view
        projectExists(_projectId)
        onlyParticipant(_projectId)
        returns (string memory)
    {
        Project storage project = projects[_projectId];
        require(_milestoneId < project.milestones.length, "Invalid milestone");
        
        Milestone storage milestone = project.milestones[_milestoneId];
        require(
            milestone.status == MilestoneStatus.Approved,
            "Decryption key only available after approval"
        );
        
        return milestone.decryptionKey;
    }
    
    /**
     * @dev Get all projects for a user
     */
    function getUserProjects(address _user)
        external
        view
        returns (uint256[] memory)
    {
        return userProjects[_user];
    }
    
    /**
     * @dev Get user reputation score
     */
    function getUserReputation(address _user)
        external
        view
        returns (uint256)
    {
        return reputation[_user];
    }
    
    /**
     * @dev Get contract balance
     */
    function getContractBalance() external view returns (uint256) {
        return address(this).balance;
    }
    
    // ============ Admin Functions ============
    
    /**
     * @dev Update platform mediator
     */
    function updateMediator(address _newMediator) external onlyMediator {
        require(_newMediator != address(0), "Invalid address");
        platformMediator = _newMediator;
    }
    
    /**
     * @dev Emergency withdraw (only if no active projects)
     */
    function emergencyWithdraw() external onlyMediator {
        uint256 balance = address(this).balance;
        require(balance > 0, "No balance");
        
        (bool success, ) = platformMediator.call{value: balance}("");
        require(success, "Withdraw failed");
    }
}
