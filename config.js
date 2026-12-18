// Nastavení stránky. Heslo se mění skriptem: python3 build/set_password.py
// passwordHash = SHA-256 z „lego-organizace:“ + heslo; null = stránka bez hesla.
// dataRepo = soukromý repozitář se sdílenou evidencí (předvyplní se při připojení), např. 'ucet/lego-data'
window.APP_CONFIG = { dataRepo: null, passwordHash: '104a5d663fa56d00a432e8ec9170d6c5d57bb2251c2b14b91293ea094908e14d' };
