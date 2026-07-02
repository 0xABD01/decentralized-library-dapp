// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

contract Library {

    // ── Structs ───────────────────────────────────────────────────────────────

    struct User {
        address addr;
        string  username;
        string  email;
        bool    isAdmin;
        bool    exists;
    }

    struct Book {
        uint256 id;
        string  title;
        string  author;
        string  genre;
        bool    available;
        bool    deleted;
        address borrower;
        uint256 borrowedAt;
    }

    // ── State ─────────────────────────────────────────────────────────────────

    address public owner;
    uint256 private _bookCounter;

    mapping(address => User)      private _users;
    address[]                     private _userList;

    Book[]                        private _books;
    mapping(address => uint256[]) private _borrowed;

    // ── Events ────────────────────────────────────────────────────────────────

    event Registered   (address indexed user, string username);
    event BookAdded    (uint256 indexed id, string title, string author);
    event BookRemoved  (uint256 indexed id);
    event BookBorrowed (uint256 indexed id, address indexed user);
    event BookReturned (uint256 indexed id, address indexed user);
    event AdminGranted (address indexed user);
    event AdminRevoked (address indexed user);

    // ── Modifiers ─────────────────────────────────────────────────────────────

    modifier onlyOwner()      { require(msg.sender == owner,                "Owner only");     _; }
    modifier onlyAdmin()      { require(_users[msg.sender].isAdmin,         "Admin only");     _; }
    modifier onlyRegistered() { require(_users[msg.sender].exists,          "Register first"); _; }

    // ── Constructor ───────────────────────────────────────────────────────────

    constructor() {
        owner = msg.sender;
        _users[msg.sender] = User(msg.sender, "Owner", "", true, true);
        _userList.push(msg.sender);
    }

    // ── Auth ──────────────────────────────────────────────────────────────────

    function register(string calldata _username, string calldata _email) external {
        require(!_users[msg.sender].exists,       "Already registered");
        require(bytes(_username).length >= 3,     "Username min 3 chars");
        _users[msg.sender] = User(msg.sender, _username, _email, false, true);
        _userList.push(msg.sender);
        emit Registered(msg.sender, _username);
    }

    function getProfile(address _addr) external view returns (
        string memory username,
        string memory email,
        bool isAdmin,
        bool exists
    ) {
        User storage u = _users[_addr];
        return (u.username, u.email, u.isAdmin, u.exists);
    }

    // ── Admin management ──────────────────────────────────────────────────────

    function grantAdmin(address _addr) external onlyOwner {
        require(_users[_addr].exists, "User not registered");
        _users[_addr].isAdmin = true;
        emit AdminGranted(_addr);
    }

    function revokeAdmin(address _addr) external onlyOwner {
        require(_addr != owner, "Cannot revoke owner");
        _users[_addr].isAdmin = false;
        emit AdminRevoked(_addr);
    }

    function getAllUsers() external view onlyAdmin returns (User[] memory) {
        User[] memory result = new User[](_userList.length);
        for (uint256 i = 0; i < _userList.length; i++) {
            result[i] = _users[_userList[i]];
        }
        return result;
    }

    // ── Books (admin) ──────────────────────────────────────────────────────────

    function addBook(
        string calldata _title,
        string calldata _author,
        string calldata _genre
    ) external onlyAdmin {
        require(bytes(_title).length  > 0, "Title required");
        require(bytes(_author).length > 0, "Author required");
        _bookCounter++;
        _books.push(Book(_bookCounter, _title, _author, _genre, true, false, address(0), 0));
        emit BookAdded(_bookCounter, _title, _author);
    }

    function removeBook(uint256 _id) external onlyAdmin {
        for (uint256 i = 0; i < _books.length; i++) {
            if (_books[i].id == _id && !_books[i].deleted) {
                require(_books[i].available, "Book is currently borrowed");
                _books[i].deleted = true;
                emit BookRemoved(_id);
                return;
            }
        }
        revert("Book not found");
    }

    // ── Books (user) ──────────────────────────────────────────────────────────

    function getBooks() external view returns (Book[] memory) {
        uint256 count = 0;
        for (uint256 i = 0; i < _books.length; i++) {
            if (!_books[i].deleted) count++;
        }
        Book[] memory result = new Book[](count);
        uint256 j = 0;
        for (uint256 i = 0; i < _books.length; i++) {
            if (!_books[i].deleted) result[j++] = _books[i];
        }
        return result;
    }

    function borrowBook(uint256 _id) external onlyRegistered {
        for (uint256 i = 0; i < _books.length; i++) {
            if (_books[i].id == _id && !_books[i].deleted) {
                require(_books[i].available, "Not available");
                _books[i].available  = false;
                _books[i].borrower   = msg.sender;
                _books[i].borrowedAt = block.timestamp;
                _borrowed[msg.sender].push(_id);
                emit BookBorrowed(_id, msg.sender);
                return;
            }
        }
        revert("Book not found");
    }

    function returnBook(uint256 _id) external onlyRegistered {
        for (uint256 i = 0; i < _books.length; i++) {
            if (_books[i].id == _id) {
                require(_books[i].borrower == msg.sender, "Not your book");
                _books[i].available  = true;
                _books[i].borrower   = address(0);
                _books[i].borrowedAt = 0;
                _removeBorrowed(msg.sender, _id);
                emit BookReturned(_id, msg.sender);
                return;
            }
        }
        revert("Book not found");
    }

    function getMyBorrowedBooks() external view onlyRegistered returns (uint256[] memory) {
        return _borrowed[msg.sender];
    }

    // ── Stats ─────────────────────────────────────────────────────────────────

    function getStats() external view returns (
        uint256 totalBooks,
        uint256 availableBooks,
        uint256 totalUsers,
        uint256 borrowedBooks
    ) {
        uint256 total = 0;
        uint256 avail = 0;
        for (uint256 i = 0; i < _books.length; i++) {
            if (!_books[i].deleted) {
                total++;
                if (_books[i].available) avail++;
            }
        }
        return (total, avail, _userList.length, total - avail);
    }

    // ── Internal ──────────────────────────────────────────────────────────────

    function _removeBorrowed(address _user, uint256 _id) internal {
        uint256[] storage arr = _borrowed[_user];
        for (uint256 i = 0; i < arr.length; i++) {
            if (arr[i] == _id) {
                arr[i] = arr[arr.length - 1];
                arr.pop();
                return;
            }
        }
    }
}
