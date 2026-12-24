import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';

const navy = Color(0xFF10245F);
const blue = Color(0xFF2563EB);
const storage = FlutterSecureStorage();
const logoPickerChannel = MethodChannel('com.harixtech/vasool360/logo_picker');

void main() => runApp(const VasoolApp());

class VasoolApp extends StatefulWidget {
  const VasoolApp({super.key});

  @override
  State<VasoolApp> createState() => _VasoolAppState();
}

class _VasoolAppState extends State<VasoolApp> {
  ThemeMode _themeMode = ThemeMode.light;
  String? _logoPath;
  bool _settingsLoaded = false;

  @override
  void initState() {
    super.initState();
    _loadAppearance();
  }

  Future<void> _loadAppearance() async {
    final prefs = await SharedPreferences.getInstance();
    if (!mounted) return;
    setState(() {
      _themeMode = prefs.getBool('app_dark_mode') == true
          ? ThemeMode.dark
          : ThemeMode.light;
      _logoPath = prefs.getString('app_custom_logo');
      _settingsLoaded = true;
    });
  }

  Future<void> _setDarkMode(bool enabled) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('app_dark_mode', enabled);
    if (mounted) {
      setState(() => _themeMode = enabled ? ThemeMode.dark : ThemeMode.light);
    }
  }

  Future<String?> _pickLogo() async {
    final savedPath = await logoPickerChannel.invokeMethod<String>('pickLogo');
    if (savedPath == null) return null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('app_custom_logo', savedPath);
    if (mounted) setState(() => _logoPath = savedPath);
    return savedPath;
  }

  Future<void> _resetLogo() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('app_custom_logo');
    if (mounted) setState(() => _logoPath = null);
  }

  ThemeData _buildTheme(Brightness brightness) {
    final dark = brightness == Brightness.dark;
    return ThemeData(
      colorScheme: ColorScheme.fromSeed(
        seedColor: navy,
        brightness: brightness,
      ),
      scaffoldBackgroundColor: dark
          ? const Color(0xFF101827)
          : const Color(0xFFF3F6FC),
      useMaterial3: true,
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: dark ? const Color(0xFF1E293B) : Colors.white,
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final home = _settingsLoaded
        ? AppGate(
            themeMode: _themeMode,
            logoPath: _logoPath,
            onDarkModeChanged: _setDarkMode,
            onPickLogo: _pickLogo,
            onResetLogo: _resetLogo,
          )
        : const Scaffold(body: Center(child: CircularProgressIndicator()));
    return MaterialApp(
      title: 'Vasool360 Mobile',
      debugShowCheckedModeBanner: false,
      theme: _buildTheme(Brightness.light),
      darkTheme: _buildTheme(Brightness.dark),
      themeMode: _themeMode,
      home: home,
    );
  }
}

class BrandLogo extends StatelessWidget {
  const BrandLogo({super.key, required this.path, required this.size});
  final String? path;
  final double size;

  @override
  Widget build(BuildContext context) {
    final fallback = Image.asset(
      'assets/vasool_app_icon.png',
      width: size,
      height: size,
      fit: BoxFit.contain,
    );
    return ClipRRect(
      borderRadius: BorderRadius.circular(size * 0.18),
      child: Container(
        width: size,
        height: size,
        color: Colors.white,
        alignment: Alignment.center,
        child: path == null
            ? fallback
            : Image.file(
                File(path!),
                width: size,
                height: size,
                fit: BoxFit.contain,
                errorBuilder: (context, error, stackTrace) => fallback,
              ),
      ),
    );
  }
}

class AppSettingsScreen extends StatefulWidget {
  const AppSettingsScreen({
    super.key,
    required this.darkMode,
    required this.logoPath,
    required this.onDarkModeChanged,
    required this.onPickLogo,
    required this.onResetLogo,
  });
  final bool darkMode;
  final String? logoPath;
  final Future<void> Function(bool) onDarkModeChanged;
  final Future<String?> Function() onPickLogo;
  final Future<void> Function() onResetLogo;

  @override
  State<AppSettingsScreen> createState() => _AppSettingsScreenState();
}

class _AppSettingsScreenState extends State<AppSettingsScreen> {
  late bool _darkMode = widget.darkMode;
  late String? _logoPath = widget.logoPath;
  bool _choosingLogo = false;

  Future<void> _chooseLogo() async {
    setState(() => _choosingLogo = true);
    try {
      final selectedPath = await widget.onPickLogo();
      if (!mounted) return;
      if (selectedPath != null) {
        setState(() => _logoPath = selectedPath);
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('App logo saved on this device.')),
        );
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not select logo: $error')),
        );
      }
    } finally {
      if (mounted) setState(() => _choosingLogo = false);
    }
  }

  Future<void> _restoreDefaultLogo() async {
    await widget.onResetLogo();
    if (mounted) setState(() => _logoPath = null);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('App settings')),
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: SwitchListTile.adaptive(
            secondary: Icon(
              _darkMode ? Icons.dark_mode_outlined : Icons.light_mode_outlined,
            ),
            title: const Text('Dark theme'),
            subtitle: Text(
              _darkMode ? 'Dark appearance is on' : 'Light appearance is on',
            ),
            value: _darkMode,
            onChanged: (value) async {
              setState(() => _darkMode = value);
              await widget.onDarkModeChanged(value);
            },
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'App logo',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    BrandLogo(path: _logoPath, size: 72),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Text(
                        _logoPath == null
                            ? 'Using the default Vasool360 logo.'
                            : 'Using your selected logo on this device.',
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    FilledButton.icon(
                      onPressed: _choosingLogo ? null : _chooseLogo,
                      icon: _choosingLogo
                          ? const SizedBox(
                              height: 18,
                              width: 18,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.image_outlined),
                      label: const Text('Choose from gallery'),
                    ),
                    if (_logoPath != null)
                      OutlinedButton.icon(
                        onPressed: _restoreDefaultLogo,
                        icon: const Icon(Icons.restore),
                        label: const Text('Use default'),
                      ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  'The selected image is saved only on this phone.',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
          ),
        ),
      ],
    ),
  );
}

class CrmApi {
  CrmApi(this.baseUrl, this.token);
  final String baseUrl;
  final String token;
  final http.Client _client = http.Client();

  Uri _uri(String path) =>
      Uri.parse('${baseUrl.replaceAll(RegExp(r'/+$'), '')}$path');

  Future<Map<String, dynamic>> request(
    String method,
    String path, [
    Map<String, dynamic>? body,
  ]) async {
    final headers = <String, String>{'Content-Type': 'application/json'};
    if (token.isNotEmpty) headers['Authorization'] = 'Bearer $token';
    late http.Response response;
    switch (method) {
      case 'POST':
        response = await _client
            .post(_uri(path), headers: headers, body: jsonEncode(body ?? {}))
            .timeout(const Duration(seconds: 20));
      case 'GET':
      default:
        response = await _client
            .get(_uri(path), headers: headers)
            .timeout(const Duration(seconds: 20));
    }
    final decoded = response.body.isEmpty
        ? <String, dynamic>{}
        : jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(
        decoded['error']?.toString() ??
            'CRM request failed (${response.statusCode})',
      );
    }
    return decoded;
  }

  Future<List<dynamic>> branches() async =>
      (await request('GET', '/auth/public-branches'))['branches']
          as List<dynamic>? ??
      [];

  Future<Map<String, dynamic>> login(
    String username,
    String password,
    String branchId,
  ) async => request('POST', '/auth/login', {
    'username': username,
    'password': password,
    if (branchId.isNotEmpty) 'branchId': branchId,
  });

  Future<Map<String, dynamic>> bootstrap() async =>
      request('GET', '/bootstrap');

  Future<Map<String, dynamic>> collect(Map<String, dynamic> payload) async =>
      request('POST', '/collections', payload);
}

class AppGate extends StatefulWidget {
  const AppGate({
    super.key,
    required this.themeMode,
    required this.logoPath,
    required this.onDarkModeChanged,
    required this.onPickLogo,
    required this.onResetLogo,
  });
  final ThemeMode themeMode;
  final String? logoPath;
  final Future<void> Function(bool) onDarkModeChanged;
  final Future<String?> Function() onPickLogo;
  final Future<void> Function() onResetLogo;
  @override
  State<AppGate> createState() => _AppGateState();
}

class _AppGateState extends State<AppGate> {
  String? _token;
  String _baseUrl = 'http://10.0.2.2:3000/api';
  Map<String, dynamic>? _user;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _restore();
  }

  Future<void> _restore() async {
    final prefs = await SharedPreferences.getInstance();
    final token = await storage.read(key: 'crm_token');
    if (!mounted) return;
    setState(() {
      _baseUrl = prefs.getString('crm_base_url') ?? _baseUrl;
      _token = token;
      final saved = prefs.getString('crm_user');
      if (saved != null) _user = jsonDecode(saved) as Map<String, dynamic>;
      _loading = false;
    });
  }

  Future<void> _signedIn(
    String url,
    String token,
    Map<String, dynamic> user,
  ) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('crm_base_url', url);
    await prefs.setString('crm_user', jsonEncode(user));
    await storage.write(key: 'crm_token', value: token);
    if (!mounted) return;
    setState(() {
      _baseUrl = url;
      _token = token;
      _user = user;
    });
  }

  Future<void> _signOut() async {
    final prefs = await SharedPreferences.getInstance();
    await storage.delete(key: 'crm_token');
    await prefs.remove('crm_user');
    if (!mounted) return;
    setState(() {
      _token = null;
      _user = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (_token == null || _user == null) {
      return LoginScreen(
        baseUrl: _baseUrl,
        logoPath: widget.logoPath,
        onOpenSettings: _openSettings,
        onSignedIn: _signedIn,
      );
    }
    return CrmHome(
      baseUrl: _baseUrl,
      token: _token!,
      user: _user!,
      logoPath: widget.logoPath,
      onOpenSettings: _openSettings,
      onSignOut: _signOut,
    );
  }

  void _openSettings() {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => AppSettingsScreen(
          darkMode: widget.themeMode == ThemeMode.dark,
          logoPath: widget.logoPath,
          onDarkModeChanged: widget.onDarkModeChanged,
          onPickLogo: widget.onPickLogo,
          onResetLogo: widget.onResetLogo,
        ),
      ),
    );
  }
}

class LoginScreen extends StatefulWidget {
  const LoginScreen({
    super.key,
    required this.baseUrl,
    required this.logoPath,
    required this.onOpenSettings,
    required this.onSignedIn,
  });
  final String baseUrl;
  final String? logoPath;
  final VoidCallback onOpenSettings;
  final Future<void> Function(String, String, Map<String, dynamic>) onSignedIn;
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  late final TextEditingController _url = TextEditingController(
    text: widget.baseUrl,
  );
  final _username = TextEditingController();
  final _password = TextEditingController();
  List<dynamic> _branches = [];
  String _branch = '';
  String? _error;
  bool _busy = false;
  bool _showUrl = false;

  Future<void> _loadBranches() async {
    try {
      final list = await CrmApi(_url.text.trim(), '').branches();
      if (!mounted) return;
      setState(() {
        _branches = list;
        if (_branch.isEmpty && list.isNotEmpty) {
          _branch = (list.first as Map)['id'].toString();
        }
      });
    } catch (_) {
      if (mounted) setState(() => _branches = []);
    }
  }

  Future<void> _login() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final result = await CrmApi(
        _url.text.trim(),
        '',
      ).login(_username.text.trim(), _password.text, _branch);
      await widget.onSignedIn(
        _url.text.trim(),
        result['token'].toString(),
        Map<String, dynamic>.from(result['user'] as Map),
      );
    } catch (e) {
      if (mounted) {
        setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void initState() {
    super.initState();
    _loadBranches();
  }

  @override
  void dispose() {
    _url.dispose();
    _username.dispose();
    _password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Sign in to Vasool360'),
      actions: [
        IconButton(
          tooltip: 'Appearance and logo settings',
          onPressed: widget.onOpenSettings,
          icon: const Icon(Icons.settings_outlined),
        ),
      ],
    ),
    body: SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 440),
            child: Card(
              elevation: 2,
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Center(child: BrandLogo(path: widget.logoPath, size: 76)),
                    const SizedBox(height: 12),
                    const Text(
                      'Vasool360',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 28,
                        fontWeight: FontWeight.w800,
                        color: navy,
                      ),
                    ),
                    const Text(
                      'Admin & Collection Staff',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: Colors.blueGrey),
                    ),
                    const SizedBox(height: 24),
                    if (_error != null) ...[
                      Text(_error!, style: const TextStyle(color: Colors.red)),
                      const SizedBox(height: 12),
                    ],
                    TextField(
                      controller: _username,
                      decoration: const InputDecoration(
                        labelText: 'Username',
                        prefixIcon: Icon(Icons.person_outline),
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _password,
                      obscureText: true,
                      onSubmitted: (_) => _login(),
                      decoration: const InputDecoration(
                        labelText: 'Password',
                        prefixIcon: Icon(Icons.lock_outline),
                      ),
                    ),
                    if (_branches.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      DropdownButtonFormField<String>(
                        initialValue: _branch,
                        decoration: const InputDecoration(
                          labelText: 'Branch',
                          prefixIcon: Icon(Icons.business_outlined),
                        ),
                        items: _branches.map((raw) {
                          final b = Map<String, dynamic>.from(raw as Map);
                          return DropdownMenuItem(
                            value: b['id'].toString(),
                            child: Text(
                              b['name'].toString(),
                              overflow: TextOverflow.ellipsis,
                            ),
                          );
                        }).toList(),
                        onChanged: (v) => setState(() => _branch = v ?? ''),
                      ),
                    ],
                    const SizedBox(height: 18),
                    FilledButton.icon(
                      onPressed: _busy ? null : _login,
                      icon: _busy
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.login),
                      label: Text(_busy ? 'Connecting...' : 'Sign in to CRM'),
                    ),
                    const SizedBox(height: 12),
                    TextButton.icon(
                      onPressed: () => setState(() => _showUrl = !_showUrl),
                      icon: const Icon(Icons.settings_ethernet),
                      label: const Text('CRM server address'),
                    ),
                    if (_showUrl) ...[
                      TextField(
                        controller: _url,
                        keyboardType: TextInputType.url,
                        decoration: const InputDecoration(
                          labelText: 'API base URL',
                          hintText: 'http://192.168.1.20:3000/api',
                        ),
                      ),
                      const SizedBox(height: 6),
                      const Text(
                        'Emulator default: http://10.0.2.2:3000/api. Physical phones need your PC LAN IP.',
                        style: TextStyle(fontSize: 12, color: Colors.blueGrey),
                      ),
                      TextButton(
                        onPressed: _loadBranches,
                        child: const Text('Check server / load branches'),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

class CrmHome extends StatefulWidget {
  const CrmHome({
    super.key,
    required this.baseUrl,
    required this.token,
    required this.user,
    required this.logoPath,
    required this.onOpenSettings,
    required this.onSignOut,
  });
  final String baseUrl;
  final String token;
  final Map<String, dynamic> user;
  final String? logoPath;
  final VoidCallback onOpenSettings;
  final Future<void> Function() onSignOut;
  @override
  State<CrmHome> createState() => _CrmHomeState();
}

class _CrmHomeState extends State<CrmHome> {
  late final CrmApi _api = CrmApi(widget.baseUrl, widget.token);
  Map<String, dynamic> _data = {};
  bool _loading = true;
  String? _error;
  int _tab = 0;
  List<Map<String, dynamic>> _queue = [];
  bool _syncing = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final prefs = await SharedPreferences.getInstance();
    try {
      final result = await _api.bootstrap();
      final snapshot = Map<String, dynamic>.from(result['data'] as Map? ?? {});
      await prefs.setString(
        'crm_snapshot_${widget.user['staffId']}',
        jsonEncode(snapshot),
      );
      if (mounted) {
        setState(() {
          _data = snapshot;
          _loading = false;
        });
      }
      await _restoreQueue();
    } catch (e) {
      final cached = prefs.getString('crm_snapshot_${widget.user['staffId']}');
      if (!mounted) return;
      setState(() {
        _data = cached == null
            ? {}
            : Map<String, dynamic>.from(jsonDecode(cached) as Map);
        _loading = false;
        _error = 'CRM offline. Showing last saved data.';
      });
      await _restoreQueue();
    }
  }

  Future<void> _restoreQueue() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString('collection_queue_${widget.user['staffId']}');
    if (raw != null && mounted) {
      setState(
        () => _queue = (jsonDecode(raw) as List)
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList(),
      );
    }
  }

  Future<void> _saveQueue() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      'collection_queue_${widget.user['staffId']}',
      jsonEncode(_queue),
    );
  }

  List<Map<String, dynamic>> get _customers =>
      ((_data['customers'] as List?) ?? [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
  List<Map<String, dynamic>> get _loans => ((_data['loans'] as List?) ?? [])
      .map((e) => Map<String, dynamic>.from(e as Map))
      .where((l) => l['status'] == 'Active')
      .toList();
  bool get _isStaff => (widget.user['role'] ?? '')
      .toString()
      .toLowerCase()
      .contains('collection');

  double _outstanding(Map<String, dynamic> loan) {
    final schedule = (loan['schedule'] as List? ?? []).cast<Map>();
    return schedule.fold<double>(
      0,
      (sum, row) =>
          sum +
          (((row['dueAmount'] as num?)?.toDouble() ?? 0) -
                  ((row['paidAmount'] as num?)?.toDouble() ?? 0))
              .clamp(0, double.infinity),
    );
  }

  double _dueNow(Map<String, dynamic> loan) {
    final today = DateTime.now();
    final todayIso =
        '${today.year.toString().padLeft(4, '0')}-${today.month.toString().padLeft(2, '0')}-${today.day.toString().padLeft(2, '0')}';
    final schedule = (loan['schedule'] as List? ?? []).cast<Map>();
    return schedule.fold<double>(0, (sum, row) {
      final rawDate = (row['dueDate'] ?? '').toString();
      if (rawDate.length < 10) return sum;
      final dueDate = rawDate.substring(0, 10);
      if (dueDate.isEmpty || dueDate.compareTo(todayIso) > 0) return sum;
      final remaining =
          ((row['dueAmount'] as num?)?.toDouble() ?? 0) -
          ((row['paidAmount'] as num?)?.toDouble() ?? 0);
      return sum + remaining.clamp(0, double.infinity);
    });
  }

  String _money(num value) => '₹${value.toStringAsFixed(0)}';

  Future<Position?> _position() async {
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        return null;
      }
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        return null;
      }
      return await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 10),
        ),
      );
    } catch (_) {
      return null;
    }
  }

  Future<void> _collect(Map<String, dynamic> loan) async {
    final amountController = TextEditingController(
      text: _dueNow(loan).toStringAsFixed(0),
    );
    final amount = await showDialog<double>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('Collect · ${loan['id']}'),
        content: TextField(
          controller: amountController,
          autofocus: true,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: const InputDecoration(labelText: 'Amount received (₹)'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () =>
                Navigator.pop(context, double.tryParse(amountController.text)),
            child: const Text('Save collection'),
          ),
        ],
      ),
    );
    amountController.dispose();
    if (amount == null || amount <= 0) return;
    final position = await _position();
    final now = DateTime.now();
    final payload = <String, dynamic>{
      'loanId': loan['id'],
      'date':
          '${now.year.toString().padLeft(4, '0')}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}',
      'dueAmount': _dueNow(loan),
      'paidAmount': amount,
      'penaltyAmount': 0,
      'originalPenalty': 0,
      'paymentMode': 'Cash',
      'cashAmount': amount,
      'bankAmount': 0,
      'selectionMode': 'FIFO',
      'selectedInstallmentNos': <int>[],
      'remarks': 'Collected from Vasool360 Mobile',
      'clientTxnId':
          'MOB-${widget.user['staffId']}-${now.microsecondsSinceEpoch}',
      'gpsLat': position?.latitude.toString() ?? '',
      'gpsLng': position?.longitude.toString() ?? '',
    };
    try {
      await _api.collect(payload);
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Collection saved to CRM')));
      await _load();
    } catch (e) {
      _queue.add(payload);
      await _saveQueue();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Offline: saved on this phone (${_queue.length} pending)',
          ),
        ),
      );
    }
  }

  Future<void> _syncQueue() async {
    if (_syncing || _queue.isEmpty) return;
    setState(() => _syncing = true);
    final remaining = <Map<String, dynamic>>[];
    for (final item in _queue) {
      try {
        await _api.collect(item);
      } catch (_) {
        remaining.add(item);
      }
    }
    _queue = remaining;
    await _saveQueue();
    await _load();
    if (mounted) setState(() => _syncing = false);
  }

  Future<void> _navigate(Map<String, dynamic> customer) async {
    final lat = double.tryParse('${customer['lat'] ?? ''}');
    final lng = double.tryParse('${customer['lng'] ?? ''}');
    if (lat == null || lng == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Customer GPS location is not available')),
      );
      return;
    }
    await launchUrl(
      Uri.parse('google.navigation:q=$lat,$lng&mode=d'),
      mode: LaunchMode.externalApplication,
    );
  }

  @override
  Widget build(BuildContext context) {
    final loans = _loans;
    final customers = _customers;
    return Scaffold(
      appBar: AppBar(
        backgroundColor: navy,
        foregroundColor: Colors.white,
        leading: Padding(
          padding: const EdgeInsets.all(7),
          child: BrandLogo(path: widget.logoPath, size: 42),
        ),
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Vasool360'),
            Text(
              '${widget.user['name']} · ${widget.user['role']}',
              style: const TextStyle(fontSize: 12, color: Colors.white70),
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Settings',
            onPressed: widget.onOpenSettings,
            icon: const Icon(Icons.settings_outlined),
          ),
          IconButton(onPressed: _load, icon: const Icon(Icons.sync)),
          IconButton(
            onPressed: widget.onSignOut,
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _load,
              child: _tab == 0
                  ? _dashboard(loans, customers)
                  : _routes(loans, customers),
            ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (v) => setState(() => _tab = v),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.dashboard_outlined),
            label: 'Overview',
          ),
          NavigationDestination(
            icon: Icon(Icons.route_outlined),
            label: 'Collections',
          ),
        ],
      ),
    );
  }

  Widget _dashboard(
    List<Map<String, dynamic>> loans,
    List<Map<String, dynamic>> customers,
  ) {
    final dueTotal = loans.fold<double>(
      0,
      (sum, loan) => sum + _outstanding(loan),
    );
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (_error != null)
          Card(
            color: Colors.orange.shade50,
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Text(_error!),
            ),
          ),
        if (_queue.isNotEmpty)
          Card(
            color: Colors.amber.shade50,
            child: ListTile(
              leading: const Icon(Icons.cloud_upload_outlined),
              title: Text('${_queue.length} collections pending sync'),
              trailing: TextButton(
                onPressed: _syncing ? null : _syncQueue,
                child: Text(_syncing ? 'Syncing' : 'Sync now'),
              ),
            ),
          ),
        Row(
          children: [
            Expanded(
              child: _metric(
                'Active Loans',
                '${loans.length}',
                Icons.account_balance_wallet_outlined,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _metric(
                'Schedule Balance',
                _money(dueTotal),
                Icons.payments_outlined,
              ),
            ),
          ],
        ),
        const SizedBox(height: 14),
        Card(
          child: ListTile(
            leading: const Icon(Icons.people_outline, color: blue),
            title: const Text('CRM Connected'),
            subtitle: Text(
              '${customers.length} customers · ${_data['source'] ?? 'cached'}',
            ),
            trailing: const Icon(Icons.verified, color: Colors.green),
          ),
        ),
        if (_isStaff)
          Card(
            child: ListTile(
              leading: const Icon(Icons.route, color: navy),
              title: const Text('Assigned collection route'),
              subtitle: Text(
                'Line ${widget.user['lineId'] ?? 'not assigned'} · Branch ${widget.user['branchId'] ?? ''}',
              ),
              onTap: () => setState(() => _tab = 1),
            ),
          ),
        const SizedBox(height: 8),
        Text(
          'Recent active loans',
          style: Theme.of(context).textTheme.titleMedium
              ?.copyWith(fontWeight: FontWeight.bold),
        ),
        ...loans.take(8).map((loan) => _loanTile(loan, customers)),
      ],
    );
  }

  Widget _routes(
    List<Map<String, dynamic>> loans,
    List<Map<String, dynamic>> customers,
  ) {
    final lineId = (widget.user['lineId'] ?? '').toString();
    final routeMap = Map<String, dynamic>.from(
      _data['lineRouteOrders'] as Map? ?? {},
    );
    final order = (routeMap[lineId] as List? ?? [])
        .map((e) => e.toString())
        .toList();
    final sortedLoans = [...loans]
      ..sort((a, b) {
        final ai = order.indexOf('${a['customerId']}');
        final bi = order.indexOf('${b['customerId']}');
        return (ai < 0 ? 999999 : ai).compareTo(bi < 0 ? 999999 : bi);
      });
    final visible = _isStaff && lineId.isNotEmpty
        ? sortedLoans.where((l) => l['lineId'] == lineId).toList()
        : sortedLoans;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (_error != null)
          Card(
            color: Colors.orange.shade50,
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Text(_error!),
            ),
          ),
        if (_queue.isNotEmpty)
          Card(
            color: Colors.amber.shade50,
            child: ListTile(
              title: Text('${_queue.length} offline collections'),
              trailing: TextButton(
                onPressed: _syncQueue,
                child: const Text('Sync'),
              ),
            ),
          ),
        Text(
          _isStaff ? 'My collection route' : 'Collection loans',
          style: Theme.of(context).textTheme.titleLarge
              ?.copyWith(fontWeight: FontWeight.bold),
        ),
        const SizedBox(height: 8),
        if (visible.isEmpty)
          const Card(
            child: Padding(
              padding: EdgeInsets.all(24),
              child: Text('No active loans on this route.'),
            ),
          ),
        ...visible.map((loan) => _loanTile(loan, customers)),
      ],
    );
  }

  Widget _metric(String title, String value, IconData icon) => Card(
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: blue),
          const SizedBox(height: 10),
          Text(
            value,
            style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
          ),
          Text(
            title,
            style: const TextStyle(color: Colors.blueGrey, fontSize: 12),
          ),
        ],
      ),
    ),
  );

  Widget _loanTile(
    Map<String, dynamic> loan,
    List<Map<String, dynamic>> customers,
  ) {
    final customer = customers
        .where((c) => c['id'] == loan['customerId'])
        .firstOrNull;
    final balance = _outstanding(loan);
    return Card(
      margin: const EdgeInsets.only(bottom: 9),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          children: [
            Row(
              children: [
                const Icon(Icons.person_pin_circle_outlined, color: blue),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        customer?['name']?.toString() ??
                            '${loan['customerId']}',
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
                      Text(
                        '${loan['id']} · ${loan['loanType']}',
                        style: const TextStyle(
                          fontSize: 12,
                          color: Colors.blueGrey,
                        ),
                      ),
                    ],
                  ),
                ),
                Text(
                  _money(balance),
                  style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    color: navy,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Text(
                  customer?['mobile']?.toString() ?? 'No mobile',
                  style: const TextStyle(fontSize: 12),
                ),
                const Spacer(),
                if (customer != null && '${customer['lat'] ?? ''}'.isNotEmpty)
                  IconButton(
                    visualDensity: VisualDensity.compact,
                    tooltip: 'Navigate',
                    onPressed: () => _navigate(customer),
                    icon: const Icon(Icons.navigation_outlined, color: blue),
                  ),
                FilledButton.tonal(
                  onPressed: balance <= 0 ? null : () => _collect(loan),
                  child: const Text('Collect'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

extension FirstOrNull<T> on Iterable<T> {
  T? get firstOrNull => isEmpty ? null : first;
}
