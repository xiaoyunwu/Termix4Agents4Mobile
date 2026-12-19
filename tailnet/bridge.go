package main

import "C"

//export TermixTailnetStatus
func TermixTailnetStatus(dir *C.char) *C.char {
	return C.CString(statusJSON(C.GoString(dir)))
}
