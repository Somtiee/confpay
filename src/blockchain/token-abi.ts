import { parseAbi } from "viem";

/**
 * The parts of the live contracts CONFPAY calls itself, copied from the verified interfaces
 * (IERC7984, IERC7984ERC20Wrapper and Zama's ConfidentialWrapper and ACL). Everything that moves
 * confidential money goes through Zama's SDK instead.
 */
export const confidentialTokenAbi = parseAbi([
  "event ConfidentialTransfer(address indexed from, address indexed to, bytes32 indexed amount)",
  "function confidentialBalanceOf(address account) view returns (bytes32)",
  "function underlying() view returns (address)",
  "function rate() view returns (uint256)",
  "function supportsInterface(bytes4 interfaceId) view returns (bool)",
  "function owner() view returns (address)",
  "function paused() view returns (bool)",
  "function observerCount() view returns (uint256)",
  "function isBlocked(address account) view returns (bool)",
  // Takes a value the sender already holds. CONFPAY only ever asks what it would cost.
  "function confidentialTransfer(address to, bytes32 amount) returns (bytes32)",
]);

/** Who Zama's access control contract lets decrypt a value for good. */
export const aclAbi = parseAbi([
  "function persistAllowed(bytes32 handle, address account) view returns (bool)",
  "function getFHEVMExecutorAddress() view returns (address)",
]);

/** The mock USDC under the token. Anyone may create some, which is why it is worth nothing. */
export const testMoneyAbi = parseAbi([
  "function mint(address to, uint256 amount)",
  "function balanceOf(address account) view returns (uint256)",
]);

export const registryAbi = parseAbi([
  "function getConfidentialTokenAddress(address token) view returns (bool, address)",
  "function isConfidentialTokenValid(address confidentialToken) view returns (bool)",
]);

/** IERC7984, as ERC-165 reports it. */
export const ERC7984_INTERFACE = "0x4958f2a4";
