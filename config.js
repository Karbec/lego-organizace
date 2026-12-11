// Nastavení stránky. Heslo se mění skriptem: python3 build/set_password.py
// passwordHash = SHA-256 z „lego-organizace:“ + heslo; null = stránka bez hesla.
// dataRepo = soukromý repozitář se sdílenou evidencí (předvyplní se při připojení), např. 'ucet/lego-data'
window.APP_CONFIG = { dataRepo: null, passwordHash: '77a6097726d763535db129397139b0cb3fb6dd67346531a48da938eea5a06927' };
