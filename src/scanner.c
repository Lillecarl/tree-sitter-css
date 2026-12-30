#include "tree_sitter/parser.h"

#include <wctype.h>

enum TokenType {
    DESCENDANT_OP,
    PSEUDO_CLASS_SELECTOR_COLON,
    ERROR_RECOVERY,
};

static inline void advance(TSLexer *lexer) { lexer->advance(lexer, false); }

static inline void skip(TSLexer *lexer) { lexer->advance(lexer, true); }

// After a backslash, advance past the character or the line break it escapes.
static void skip_escaped(TSLexer *lexer) {
    bool is_return = lexer->lookahead == '\r';
    advance(lexer);
    if (is_return && lexer->lookahead == '\n') {
        advance(lexer);
    }
}

typedef enum {
    FOUND_BLOCK,
    FOUND_NO_BLOCK,
    FOUND_EOF,
} Lookahead;

// Look for the `{` that follows a selector. A `;` or a `}` before it means that
// this isn't a selector. Strings, comments and escapes don't count.
static Lookahead look_for_block(TSLexer *lexer) {
    bool in_line_comment = false;

    while (!lexer->eof(lexer)) {
        int32_t c = lexer->lookahead;
        advance(lexer);
        switch (c) {
            case ';':
            case '}':
                return FOUND_NO_BLOCK;
            case '{':
                return FOUND_BLOCK;
            case '\n':
                in_line_comment = false;
                break;
            case '\\':
                skip_escaped(lexer);
                break;
            case '"':
            case '\'':
                if (in_line_comment) {
                    break;
                }
                while (!lexer->eof(lexer) && lexer->lookahead != c && lexer->lookahead != '\n') {
                    bool is_escape = lexer->lookahead == '\\';
                    advance(lexer);
                    if (is_escape) {
                        skip_escaped(lexer);
                    }
                }
                advance(lexer);
                break;
            case '/':
                // `//` isn't a comment in CSS, and it can be a part of a URL. So only
                // quotes and `/*` lose their meaning after it.
                if (lexer->lookahead == '/') {
                    in_line_comment = true;
                } else if (lexer->lookahead == '*' && !in_line_comment) {
                    advance(lexer);
                    int32_t previous = 0;
                    while (!lexer->eof(lexer) && !(previous == '*' && lexer->lookahead == '/')) {
                        previous = lexer->lookahead;
                        advance(lexer);
                    }
                    advance(lexer);
                }
                break;
            default:
                break;
        }
    }
    return FOUND_EOF;
}

void *tree_sitter_css_external_scanner_create() { return NULL; }

void tree_sitter_css_external_scanner_destroy(void *payload) {}

unsigned tree_sitter_css_external_scanner_serialize(void *payload, char *buffer) { return 0; }

void tree_sitter_css_external_scanner_deserialize(void *payload, const char *buffer, unsigned length) {}

bool tree_sitter_css_external_scanner_scan(void *payload, TSLexer *lexer, const bool *valid_symbols) {
    if (valid_symbols[ERROR_RECOVERY]) {
        return false;
    }

    if (iswspace(lexer->lookahead) && valid_symbols[DESCENDANT_OP]) {
        lexer->result_symbol = DESCENDANT_OP;

        skip(lexer);
        while (iswspace(lexer->lookahead)) {
            skip(lexer);
        }
        lexer->mark_end(lexer);

        if (lexer->lookahead == '#' || lexer->lookahead == '.' || lexer->lookahead == '[' || lexer->lookahead == '-' ||
            lexer->lookahead == '*' || iswalnum(lexer->lookahead)) {
            return true;
        }

        if (lexer->lookahead == ':') {
            advance(lexer);
            if (iswspace(lexer->lookahead)) {
                return false;
            }
            return look_for_block(lexer) == FOUND_BLOCK;
        }
    }

    if (valid_symbols[PSEUDO_CLASS_SELECTOR_COLON]) {
        while (iswspace(lexer->lookahead)) {
            skip(lexer);
        }
        if (lexer->lookahead == ':') {
            advance(lexer);
            if (lexer->lookahead == ':') {
                return false;
            }
            lexer->mark_end(lexer);
            lexer->result_symbol = PSEUDO_CLASS_SELECTOR_COLON;

            // We need a `{` to be a pseudo class selector, a `;` indicates a property.
            //
            // If we're at eof, and we happened to *not* find an opening brace to indicate we have a pseudo class
            // selector, we should *still* return one at EOF. This will improve error recovery, and the malformed code
            // can be parsed as an erroneous pseudo-class selector, rather than an erroneous property.
            return look_for_block(lexer) != FOUND_NO_BLOCK;
        }
    }

    return false;
}
