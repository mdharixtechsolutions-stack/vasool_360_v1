import 'package:flutter_test/flutter_test.dart';
import 'package:vasool360_mobile/main.dart';

void main() {
  testWidgets('shows the Vasool360 CRM sign-in screen', (tester) async {
    await tester.pumpWidget(const VasoolApp());
    await tester.pumpAndSettle();
    expect(find.text('Vasool360'), findsOneWidget);
    expect(find.text('Sign in to CRM'), findsOneWidget);
  });
}
