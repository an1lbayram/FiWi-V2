const { exec, execFile } = require('child_process');
const qrcode = require('qrcode');

/**
 * Execute PowerShell command with UTF-8 encoding support.
 * Only ever used with fixed, hard-coded command strings (no user input
 * concatenated in) — safe by construction.
 */
function execPowerShell(command, options = {}) {
  return new Promise((resolve, reject) => {
    const fullCmd = `powershell -NoProfile -ExecutionPolicy Bypass -Command "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; ${command}"`;
    exec(fullCmd, { encoding: 'utf8', maxBuffer: 1024 * 1024 * 10, ...options }, (error, stdout, stderr) => {
      resolve({ stdout: stdout || '', stderr: stderr || '', error: error ? error.message : null });
    });
  });
}

/**
 * Execute a PowerShell command that needs to embed user-controlled values
 * (e.g. a Wi-Fi profile name) WITHOUT ever string-concatenating that value
 * into the command line.
 *
 * How it stays safe:
 *  - Uses execFile (no cmd.exe/shell involved at all), so shell metacharacters
 *    like & | % ^ can never be interpreted.
 *  - The PowerShell command text itself is fixed/hard-coded and passed via
 *    -EncodedCommand (base64 UTF-16LE), so there is no outer-quoting to
 *    escape and no injection surface in the command string.
 *  - User-controlled values are passed to the PowerShell process as
 *    environment variables and referenced inside the script via $env:NAME,
 *    so PowerShell treats them purely as data, never as script syntax.
 */
function execPowerShellSafe(command, envVars = {}, options = {}) {
  return new Promise((resolve) => {
    const fullCmd = `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; ${command}`;
    const encoded = Buffer.from(fullCmd, 'utf16le').toString('base64');
    const env = { ...process.env, ...envVars };

    execFile(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { encoding: 'utf8', maxBuffer: 1024 * 1024 * 10, env, ...options },
      (error, stdout, stderr) => {
        resolve({ stdout: stdout || '', stderr: stderr || '', error: error ? error.message : null });
      }
    );
  });
}

// Windows profile names are passed as data to netsh. Reject control characters,
// empty values, and unreasonable lengths before starting a child process.
function hasControlCharacter(value) {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function isValidProfileName(profileName) {
  return typeof profileName === 'string' &&
    profileName.length > 0 && profileName.length <= 256 &&
    !hasControlCharacter(profileName) &&
    profileName.trim().length > 0;
}

/**
 * Get list of saved Wi-Fi profiles
 */
async function getSavedProfiles() {
  const { stdout, error } = await execPowerShell('netsh wlan show profiles');
  if (error) {
    return { success: false, profiles: [], message: error };
  }

  const profiles = [];
  const lines = stdout.split(/\r?\n/);
  for (const line of lines) {
    if (line.includes(':')) {
      const parts = line.split(':');
      const key = parts[0].trim();
      const val = parts.slice(1).join(':').trim();

      // Matches "All User Profile", "Tüm Kullanıcı Profili", etc.
      if (
        key.toLowerCase().includes('profile') ||
        key.toLowerCase().includes('profili') ||
        key.toLowerCase().includes('user profile')
      ) {
        if (val && !profiles.includes(val)) {
          profiles.push(val);
        }
      }
    }
  }

  return { success: true, profiles };
}

/**
 * Get details & cleartext password for a specific saved Wi-Fi profile
 */
async function getProfileDetails(profileName) {
  if (!isValidProfileName(profileName)) {
    return { success: false, error: 'Invalid profile name' };
  }
  // profileName is untrusted (comes from the client). It never appears in the
  // (fixed, hard-coded) PowerShell command text itself — it travels as an
  // environment variable and is referenced via $env:FIWI_PROFILE_NAME, whose
  // value PowerShell treats purely as string data, not as script syntax. The
  // '+' below just builds the "name=<value>" argument string at runtime; it
  // still can't break out of the netsh argument because execFile (no shell)
  // passes it to netsh as a single argv entry regardless of its contents.
  const { stdout, error } = await execPowerShellSafe(
    "& netsh wlan show profile ('name=' + $env:FIWI_PROFILE_NAME) key=clear",
    { FIWI_PROFILE_NAME: profileName }
  );

  if (error) {
    return { success: false, error: error };
  }

  let ssid = profileName;
  let password = null;
  let authentication = 'Unknown';
  let cipher = 'Unknown';
  let securityKeyStatus = 'Unknown';
  let connectionType = 'ESS';

  const lines = stdout.split(/\r?\n/);

  for (const line of lines) {
    if (!line.includes(':')) continue;
    const parts = line.split(':');
    const key = parts[0].trim().toLowerCase();
    const val = parts.slice(1).join(':').trim();

    if (key.includes('ssid name') || key.includes('ssid adı')) {
      ssid = val.replace(/^"|"$/g, '');
    } else if (key.includes('authentication') || key.includes('kimlik doğrulaması')) {
      authentication = val;
    } else if (key.includes('cipher') || key.includes('şifreleme')) {
      cipher = val;
    } else if (key.includes('security key') || key.includes('güvenlik anahtarı')) {
      securityKeyStatus = val;
    } else if (
      key.includes('key content') ||
      key.includes('anahtar içeriği') ||
      key.includes('passphrase')
    ) {
      password = val;
    } else if (key.includes('type') || key.includes('türü')) {
      if (val.includes('Infrastructure') || val.includes('Altyapı')) {
        connectionType = 'Infrastructure';
      }
    }
  }

  // Generate QR Code if password is known or network is open
  let qrCodeDataUrl = null;
  let qrPayload = '';
  
  if (password) {
    let authType = 'WPA';
    if (authentication.toUpperCase().includes('WEP')) authType = 'WEP';
    else if (authentication.toUpperCase().includes('OPEN') || authentication.toUpperCase().includes('AÇIK')) authType = 'nopass';
    
    qrPayload = `WIFI:S:${ssid};T:${authType};P:${password};;`;
  } else if (authentication.toUpperCase().includes('OPEN') || authentication.toUpperCase().includes('AÇIK')) {
    qrPayload = `WIFI:S:${ssid};T:nopass;;;`;
  }

  if (qrPayload) {
    try {
      qrCodeDataUrl = await qrcode.toDataURL(qrPayload, {
        errorCorrectionLevel: 'H',
        margin: 2,
        width: 300,
        color: {
          dark: '#00f2fe',
          light: '#0a0f1d'
        }
      });
    } catch (e) {
      console.error('QR Generation failed:', e);
    }
  }

  return {
    success: true,
    name: profileName,
    ssid,
    password,
    authentication,
    cipher,
    securityKeyStatus,
    connectionType,
    qrCodeDataUrl,
    qrPayload
  };
}

/**
 * Get all saved Wi-Fi profiles with details in batch
 */
async function getAllSavedProfilesDetails() {
  const { profiles } = await getSavedProfiles();
  const results = [];

  for (const name of profiles) {
    const details = await getProfileDetails(name);
    if (details.success) {
      results.push(details);
    }
  }

  return results;
}

/**
 * Forget/Delete a Wi-Fi profile
 */
async function deleteProfile(profileName) {
  if (!isValidProfileName(profileName)) {
    return { success: false, message: 'Invalid profile name' };
  }
  // Same untrusted-input handling as getProfileDetails: profileName travels
  // via env var, never appears in the fixed PowerShell command text itself.
  const { stdout, error } = await execPowerShellSafe(
    "& netsh wlan delete profile ('name=' + $env:FIWI_PROFILE_NAME)",
    { FIWI_PROFILE_NAME: profileName }
  );
  if (error) {
    return { success: false, message: error };
  }
  return { success: true, message: stdout.trim() };
}

/**
 * Get active connected Wi-Fi interface status
 */
async function getActiveInterface() {
  const { stdout, error } = await execPowerShell('netsh wlan show interfaces');
  if (error) {
    return { success: false, connected: false, message: error };
  }

  let connected = false;
  let name = '';
  let ssid = '';
  let bssid = '';
  let radioType = '';
  let authentication = '';
  let cipher = '';
  let connectionMode = '';
  let channel = '';
  let receiveRate = '';
  let transmitRate = '';
  let signal = '0%';
  let state = '';

  const lines = stdout.split('\n');
  for (const line of lines) {
    if (!line.includes(':')) continue;
    const parts = line.split(':');
    const key = parts[0].trim().toLowerCase();
    const val = parts.slice(1).join(':').trim();

    if (key.includes('name') && !name) {
      name = val;
    } else if (key.includes('state') || key.includes('durum')) {
      state = val;
      if (val.toLowerCase().includes('connected') || val.toLowerCase().includes('bağlandı')) {
        connected = true;
      }
    } else if (key.includes('ssid') && !key.includes('bssid')) {
      ssid = val;
    } else if (key.includes('bssid')) {
      bssid = val;
    } else if (key.includes('radio type') || key.includes('Radyo türü')) {
      radioType = val;
    } else if (key.includes('authentication') || key.includes('kimlik doğrulaması')) {
      authentication = val;
    } else if (key.includes('cipher') || key.includes('şifreleme')) {
      cipher = val;
    } else if (key.includes('channel') || key.includes('kanal')) {
      channel = val;
    } else if (key.includes('receive rate') || key.includes('alma hızı')) {
      receiveRate = val;
    } else if (key.includes('transmit rate') || key.includes('iletim hızı')) {
      transmitRate = val;
    } else if (key.includes('signal') || key.includes('sinyal')) {
      signal = val;
    }
  }

  // Also query IPConfig details for IP, Subnet, Gateway, DNS
  const ipInfo = await getIpConfigDetails();

  return {
    success: true,
    connected,
    name,
    ssid,
    bssid,
    radioType,
    authentication,
    cipher,
    channel,
    receiveRate,
    transmitRate,
    signal,
    state,
    ...ipInfo
  };
}

/**
 * Get IP configuration (IP, Subnet, Gateway, DNS, Public IP)
 */
async function getIpConfigDetails() {
  const { stdout, error } = await execPowerShell(`
    Get-NetIPConfiguration | Select-Object -First 1 | ForEach-Object {
      [PSCustomObject]@{
        InterfaceAlias = $_.InterfaceAlias
        IPv4Address = ($_.IPv4Address.IPAddress -join ', ')
        IPv4DefaultGateway = ($_.IPv4DefaultGateway.NextHop -join ', ')
        DNSServer = ($_.DNSServerServerAddresses.ServerAddresses -join ', ')
      }
    } | ConvertTo-Json
  `);

  let parsed = {};
  try {
    if (!error && stdout.trim()) {
      parsed = JSON.parse(stdout.trim());
    }
  } catch (e) {
    // Fallback if JSON parse fails
  }

  return {
    ipv4: parsed.IPv4Address || 'N/A',
    gateway: parsed.IPv4DefaultGateway || 'N/A',
    dns: parsed.DNSServer || 'N/A',
    adapterAlias: parsed.InterfaceAlias || 'Wi-Fi'
  };
}

/**
 * Scan in-range Wi-Fi networks
 */
async function scanNearbyNetworks() {
  const { stdout, error } = await execPowerShell('netsh wlan show networks mode=bssid');
  if (error) return { success: false, networks: [], message: error };

  const networks = [];
  let currentNet = null;
  let currentBssid = null;
  const lines = stdout.split(/\r?\n/);
  const normalizeLabel = value => value.trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
  const hasLabel = (key, ...labels) => labels.some(label =>
    normalizeLabel(key).includes(normalizeLabel(label))
  );

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const colon = trimmed.indexOf(':');
    const key = colon < 0 ? '' : trimmed.slice(0, colon).trim();
    const value = colon < 0 ? '' : trimmed.slice(colon + 1).trim();

    // Match numbered and unnumbered SSID labels, while leaving BSSID separate.
    if (/^ssid\s*\d*$/i.test(key)) {
      if (currentNet) {
        if (currentBssid) currentNet.bssids.push(currentBssid);
        networks.push(currentNet);
      }
      currentNet = {
        ssid: value || '(Hidden SSID)',
        networkType: 'Infrastructure',
        authentication: 'Unknown',
        encryption: 'Unknown',
        bssids: []
      };
      currentBssid = null;
    } else if (currentNet && colon >= 0) {
      if (hasLabel(key, 'network type', 'a\u011f t\u00fcr\u00fc', 'a\u00c4\u0178 t\u00c3\u00bcr\u00c3\u00bc')) {
        currentNet.networkType = value;
      } else if (hasLabel(key, 'authentication', 'kimlik do\u011frulamas\u0131', 'kimlik do\u00c4\u0178rulamas\u00c4\u00b1')) {
        currentNet.authentication = value;
      } else if (hasLabel(key, 'encryption', '\u015fifreleme', '\u00c5\u0178ifreleme')) {
        currentNet.encryption = value;
      } else if (/^bssid\s*\d*$/i.test(key)) {
        if (currentBssid) currentNet.bssids.push(currentBssid);
        currentBssid = { mac: value, signal: '0%', radioType: 'Unknown', channel: 'Unknown' };
      } else if (currentBssid) {
        if (hasLabel(key, 'signal', 'sinyal')) currentBssid.signal = value;
        else if (hasLabel(key, 'radio type', 'radyo t\u00fcr\u00fc', 'radyo t\u00c3\u00bcr\u00c3\u00bc')) currentBssid.radioType = value;
        else if (hasLabel(key, 'channel', 'kanal')) currentBssid.channel = value;
      }
    }
  }
  if (currentNet) {
    if (currentBssid) currentNet.bssids.push(currentBssid);
    networks.push(currentNet);
  }

  const channelCounts = {};
  for (const net of networks) {
    for (const bssid of net.bssids) {
      const channel = Number.parseInt(bssid.channel, 10);
      if (Number.isInteger(channel) && channel > 0) {
        channelCounts[channel] = (channelCounts[channel] || 0) + 1;
      }
    }
  }
  const leastUsed = channels => channels.reduce((best, channel) =>
    (channelCounts[channel] || 0) < (channelCounts[best] || 0) ? channel : best
  );

  return {
    success: true,
    totalNetworks: networks.length,
    networks,
    channelCounts,
    recommendations: {
      recommended24GHz: leastUsed([1, 6, 11]),
      recommended5GHz: leastUsed([36, 40, 44, 48, 149, 153, 157, 161])
    }
  };
}

/**
 * Scan ARP table for local network devices
 */
async function scanLocalDevices() {
  const { stdout, error } = await execPowerShell('arp -a');
  if (error) {
    return { success: false, devices: [], message: error };
  }

  const devices = [];
  const lines = stdout.split(/\r?\n/);

  for (const line of lines) {
    const parts = line.trim().split(/\s+/);
    if (parts.length >= 3) {
      const ip = parts[0];
      const mac = parts[1];
      const type = parts[2];

      const octets = ip.split('.');
      const validIpv4 = octets.length === 4 && octets.every(part =>
        /^\d{1,3}$/.test(part) && Number(part) <= 255
      );
      const validMac = /^(?:[0-9a-f]{2}[-:]){5}[0-9a-f]{2}$/i.test(mac);
      if (validIpv4 && validMac) {
        const firstOctet = Number(octets[0]);
        if (ip === '255.255.255.255' ||
            (firstOctet >= 224 && firstOctet <= 239)) continue;

        let vendor = lookupMacVendor(mac);

        devices.push({
          ip,
          mac: mac.replace(/:/g, '-').toUpperCase(),
          type: type || 'dynamic',
          vendor
        });
      }
    }
  }

  return { success: true, count: devices.length, devices };
}

/**
 * Basic MAC Vendor prefix lookup helper
 */
function lookupMacVendor(mac) {
  const cleanMac = mac.replace(/[:-]/g, '').substring(0, 6).toUpperCase();
  const knownVendors = {
    '005056': 'VMware',
    '000C29': 'VMware',
    '001C42': 'Parallels',
    '080027': 'VirtualBox',
    'B827EB': 'Raspberry Pi Foundation',
    'DCA632': 'Raspberry Pi Foundation',
    'E45F01': 'Raspberry Pi Foundation',
    '001A11': 'Google',
    'F88FCA': 'Google',
    'D8E0E1': 'Apple',
    'F4D488': 'Apple',
    'ACDE48': 'Apple',
    'A45E60': 'Apple',
    '3C52A1': 'Intel',
    '644C76': 'Intel',
    '88B111': 'Intel',
    '00155D': 'Microsoft (Hyper-V)',
    'E0D55E': 'Samsung',
    '842519': 'Samsung',
    '704D7B': 'TP-Link',
    '50C7BF': 'TP-Link',
    '18D6C7': 'TP-Link',
    '647002': 'TP-Link',
    '8C97EA': 'Xiaomi',
    '640980': 'Xiaomi',
    '50EC50': 'ASUSTek',
    '04D9F5': 'ASUSTek'
  };

  return knownVendors[cleanMac] || 'Generic Device';
}

/**
 * Ping host to measure real-time latency
 */
function pingHost(host = '8.8.8.8') {
  // Defense in depth: strip anything that isn't a valid hostname/IP
  // character. Not strictly required for injection safety anymore (execFile
  // below never goes through a shell and takes args as an array), but keeps
  // the target sane.
  const safeHost = String(host).replace(/[^a-zA-Z0-9.-]/g, '');

  return new Promise((resolve) => {
    execFile('ping', ['-n', '1', '-w', '2000', safeHost], { encoding: 'utf8' }, (error, stdout) => {
      const out = stdout || '';
      const match = out.match(/(?:time|süre)[=<]\s*(\d+)\s*ms/i);
      const pingMs = match ? parseInt(match[1], 10) : NaN;
      resolve({
        host,
        latency: isNaN(pingMs) ? null : pingMs,
        online: !isNaN(pingMs)
      });
    });
  });
}

/**
 * Perform Security Audit on Saved Wi-Fi Profiles
 */
async function runSecurityAudit() {
  const profiles = await getAllSavedProfilesDetails();
  
  let score = 100;
  const issues = [];
  const recommendations = [];

  for (const prof of profiles) {
    const auth = (prof.authentication || '').toUpperCase();
    const pass = prof.password || '';

    // Check Open Networks
    if (auth.includes('OPEN') || auth.includes('AÇIK') || (!pass && !auth.includes('ENTERPRISE'))) {
      score -= 25;
      issues.push({
        severity: 'HIGH',
        profile: prof.ssid,
        issue: 'Open Network without Password Protection',
        detail: 'This network does not use encryption. Data transmitted can be intercepted.'
      });
      recommendations.push(`Avoid storing or automatically connecting to unencrypted open network "${prof.ssid}".`);
    }

    // Check WEP Security
    if (auth.includes('WEP')) {
      score -= 30;
      issues.push({
        severity: 'CRITICAL',
        profile: prof.ssid,
        issue: 'Deprecated WEP Encryption',
        detail: 'WEP is severely outdated and can be cracked in seconds.'
      });
      recommendations.push(`Remove network "${prof.ssid}" or update router security to WPA2/WPA3.`);
    }

    // Check Password Weakness
    if (pass) {
      if (pass.length < 8) {
        score -= 15;
        issues.push({
          severity: 'MEDIUM',
          profile: prof.ssid,
          issue: 'Weak Password Length (< 8 characters)',
          detail: 'Short passwords are vulnerable to brute-force dictionary attacks.'
        });
      } else if (/^(12345678|password|qwerty123|admin123|123456789|0123456789)$/i.test(pass)) {
        score -= 20;
        issues.push({
          severity: 'HIGH',
          profile: prof.ssid,
          issue: 'Common Dictionary Password',
          detail: 'The password is a well-known default passphrase.'
        });
        recommendations.push(`Change the Wi-Fi password for "${prof.ssid}" to a strong, unique passphrase.`);
      }
    }

    // Check Default Router SSID Names
    if (/^(tp-link|zyxel|superonline|ttnet|net-speed|tenda|asus|huawei|d-link|netgear)_[a-z0-9]+/i.test(prof.ssid || '')) {
      score -= 5;
      issues.push({
        severity: 'LOW',
        profile: prof.ssid,
        issue: 'Default Factory Router Name (SSID)',
        detail: 'Using factory SSID alerts attackers to the specific router make and potential unpatched hardware vulnerabilities.'
      });
      recommendations.push(`Consider renaming network "${prof.ssid}" to a custom non-identifying SSID name.`);
    }
  }

  // Ensure score stays between 0 and 100
  score = Math.max(0, Math.min(100, score));

  let grade = 'A+';
  if (score < 60) grade = 'F';
  else if (score < 75) grade = 'C';
  else if (score < 88) grade = 'B';
  else if (score < 95) grade = 'A';

  return {
    success: true,
    score,
    grade,
    totalProfiles: profiles.length,
    issues,
    recommendations
  };
}

/**
 * Generate CSV string from Wi-Fi profiles list
 */
function exportProfilesToCSV(profiles) {
  let csv = 'Network Name (SSID),Authentication,Cipher,Password,Security Status\n';
  profiles.forEach(p => {
    const ssid = `"${(p.ssid || p.name).replace(/"/g, '""')}"`;
    const auth = `"${(p.authentication || '').replace(/"/g, '""')}"`;
    const cipher = `"${(p.cipher || '').replace(/"/g, '""')}"`;
    const pass = `"${(p.password || '').replace(/"/g, '""')}"`;
    const sec = `"${(p.securityKeyStatus || '').replace(/"/g, '""')}"`;
    csv += `${ssid},${auth},${cipher},${pass},${sec}\n`;
  });
  return csv;
}

module.exports = {
  getSavedProfiles,
  getProfileDetails,
  getAllSavedProfilesDetails,
  deleteProfile,
  getActiveInterface,
  scanNearbyNetworks,
  scanLocalDevices,
  pingHost,
  runSecurityAudit,
  exportProfilesToCSV,
  isValidProfileName
};
