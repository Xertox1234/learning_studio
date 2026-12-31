import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/legal/legal_links.dart';

void main() {
  test('the documents are on the website that serves the API', () {
    expect(
      legalUri(LegalDoc.privacy, 'https://example.com/api/v1').toString(),
      'https://example.com/privacy',
    );
    expect(
      legalUri(LegalDoc.terms, 'http://localhost:8000/api/v1').toString(),
      'http://localhost:8000/terms',
    );
  });

  test("the plans are on the API's website", () {
    expect(
      siteUri('/subscribe', 'https://example.com/api/v1').toString(),
      'https://example.com/subscribe',
    );
  });
}
